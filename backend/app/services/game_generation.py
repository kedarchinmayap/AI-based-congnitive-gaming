"""Challenge generation for the six cognitive games.

An optional OpenAI-compatible LLM is tried once per request. Every AI response
passes a single quality-control gate (strict Pydantic validation, difficulty and
answer-key checks, licensed token checks, gentle-content checks, language
checks and duplicate checks) before it can reach the frontend. If the provider
is disabled, unavailable, malformed or rejected, a deterministic fallback is
built from language-appropriate everyday vocabulary. English vocabulary is
grounded in the licensed COCO/CLEVR metadata vendored at project root; Spanish
and French use short curated everyday lists authored for this project.

The fallback is seeded with
``sha256(game_type|difficulty|canonical_language|sorted(avoid)|attempt_index)``.
When ``avoid`` contains content keys from earlier challenges, the generator
re-seeds with increasing ``attempt_index`` values (bounded by
``MAX_FALLBACK_ATTEMPTS``) until it produces a different ``content_key``.
"""

from __future__ import annotations

import hashlib
import json
import random
from copy import deepcopy
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas import ChallengeResponse, DifficultyLiteral, GameTypeLiteral
from app.services import content_safety, nlp, llm as llm_service
from app.services.dataset import (
    all_thing_labels,
    clevr_colors,
    clevr_materials,
    clevr_shapes,
    clevr_sizes,
    supercategory_for_label,
    thing_categories_by_supercategory,
)
from app.services.language import LanguagePack, language_pack
from app.services.personalization import build_context, prompt_lines

# Difficulty-specific sizes. These stay within the fixed API contract ranges.
PAIR_COUNTS: dict[str, int] = {"easy": 3, "medium": 4, "hard": 5}
ITEM_COUNTS: dict[str, int] = {"easy": 8, "medium": 11, "hard": 14}
TARGET_ITEM_COUNTS: dict[str, int] = {"easy": 3, "medium": 4, "hard": 5}
SEQUENCE_LENGTHS: dict[str, int] = {"easy": 4, "medium": 5, "hard": 6}
NUMBER_COUNTS: dict[str, int] = {"easy": 4, "medium": 6, "hard": 8}
NUMBER_UPPER_BOUNDS: dict[str, int] = {"easy": 20, "medium": 99, "hard": 999}
STORY_STEP_COUNTS: dict[str, int] = {"easy": 3, "medium": 4, "hard": 5}

MAX_FALLBACK_ATTEMPTS = 12
MAX_RECENT_LLM_SIGNATURES = 12
NEAR_DUPLICATE_THRESHOLD = 0.85

TITLES: dict[str, str] = {
    "memory-match": "Memory Match",
    "attention-sort": "Attention Sort",
    "pattern-puzzle": "Pattern Puzzle",
    "word-recall": "Word Recall",
    "number-trail": "Number Trail",
    "story-order": "Story Order",
}

HINT_NUMBER_TRAIL = "Put the numbers in order from smallest to largest."
HINT_STORY_ORDER = "Put these everyday steps in the right order."

# Curated associations use only official COCO thing labels.
WORD_RECALL_PAIRS: tuple[tuple[str, str, str], ...] = (
    ("cup", "bottle", "A cup and a bottle both hold drinks."),
    ("bottle", "cup", "A bottle and a cup both hold drinks."),
    ("spoon", "fork", "A spoon and a fork are both used for eating."),
    ("fork", "spoon", "A fork and a spoon are both used for eating."),
    ("knife", "fork", "A knife and a fork are both used for eating."),
    ("fork", "knife", "A fork and a knife are both used for eating."),
    ("bowl", "spoon", "A bowl and a spoon are both used for eating."),
    ("chair", "couch", "A chair and a couch are both used for sitting."),
    ("couch", "chair", "A couch and a chair are both used for sitting."),
    ("banana", "apple", "A banana and an apple are both fruit."),
    ("apple", "banana", "An apple and a banana are both fruit."),
    ("orange", "apple", "An orange and an apple are both fruit."),
    ("car", "bus", "A car and a bus are both vehicles."),
    ("bus", "car", "A bus and a car are both vehicles."),
    ("dog", "cat", "A dog and a cat are both pets."),
    ("cat", "dog", "A cat and a dog are both pets."),
    ("keyboard", "mouse", "A keyboard and a mouse are both used with a computer."),
    ("mouse", "keyboard", "A mouse and a keyboard are both used with a computer."),
    ("scissors", "knife", "Scissors and a knife both cut things."),
)

WASHABLE_STORY_OBJECTS: tuple[str, ...] = (
    "cup",
    "spoon",
    "fork",
    "knife",
    "bowl",
    "bottle",
    "apple",
    "banana",
    "carrot",
    "toothbrush",
)


# ---------------------------------------------------------------------------
# Strict content schemas
# ---------------------------------------------------------------------------


class _StrictContent(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MemoryCard(_StrictContent):
    id: str = Field(min_length=1, max_length=32)
    label: str = Field(min_length=1, max_length=60)
    pair_id: str = Field(min_length=1, max_length=32)


class MemoryMatchContent(_StrictContent):
    cards: list[MemoryCard] = Field(min_length=6, max_length=10)
    explanation: str = Field(default="", min_length=0, max_length=200)

    @field_validator("cards")
    @classmethod
    def pairs_are_exact(cls, cards: list[MemoryCard]) -> list[MemoryCard]:
        if len(cards) % 2 != 0:
            raise ValueError("memory-match needs an even number of cards")
        ids = [card.id for card in cards]
        if len(set(ids)) != len(ids):
            raise ValueError("card ids must be unique")

        labels_by_pair: dict[str, set[str]] = {}
        for card in cards:
            labels_by_pair.setdefault(card.pair_id, set()).add(card.label)
            if sum(1 for other in cards if other.pair_id == card.pair_id) != 2:
                raise ValueError("each pair id must be used exactly twice")
        if any(len(labels) != 1 for labels in labels_by_pair.values()):
            raise ValueError("both cards in a pair must share the same label")

        pair_labels = [next(iter(labels)) for labels in labels_by_pair.values()]
        if len(set(pair_labels)) != len(pair_labels):
            raise ValueError("different pairs must use different labels")
        return cards


class PatternPuzzleContent(_StrictContent):
    sequence: list[str] = Field(min_length=3, max_length=6)
    options: list[str] = Field(min_length=3, max_length=3)
    answer: str = Field(min_length=1, max_length=80)
    explanation: str = Field(min_length=1, max_length=200)

    @field_validator("sequence", "options")
    @classmethod
    def items_are_nonblank(cls, value: list[str]) -> list[str]:
        if any(not item.strip() for item in value):
            raise ValueError("pattern items must not be blank")
        return value

    @field_validator("options")
    @classmethod
    def options_are_unique(cls, options: list[str]) -> list[str]:
        if len(set(options)) != len(options):
            raise ValueError("pattern options must be unique")
        return options

    @field_validator("answer")
    @classmethod
    def answer_is_an_option(cls, answer: str, info: Any) -> str:
        options = info.data.get("options")
        if options is not None and answer not in options:
            raise ValueError("answer must be one of the options")
        return answer


class AttentionItem(_StrictContent):
    id: str = Field(min_length=1, max_length=32)
    label: str = Field(min_length=1, max_length=60)
    is_target: bool


class AttentionSortContent(_StrictContent):
    target: str = Field(min_length=1, max_length=60)
    items: list[AttentionItem] = Field(min_length=8, max_length=14)
    explanation: str = Field(default="", min_length=0, max_length=200)

    @field_validator("items")
    @classmethod
    def items_are_well_formed(cls, items: list[AttentionItem]) -> list[AttentionItem]:
        ids = [item.id for item in items]
        labels = [item.label for item in items]
        if len(set(ids)) != len(ids):
            raise ValueError("item ids must be unique")
        if len(set(labels)) != len(labels):
            raise ValueError("item labels must be unique")
        targets = sum(1 for item in items if item.is_target)
        if targets < 2 or len(items) - targets < 2:
            raise ValueError("attention-sort needs at least 2 targets and 2 non-targets")
        return items


class WordRecallContent(_StrictContent):
    prompt: str = Field(min_length=1, max_length=60)
    options: list[str] = Field(min_length=3, max_length=3)
    answer: str = Field(min_length=1, max_length=60)
    explanation: str = Field(min_length=1, max_length=200)

    @field_validator("options")
    @classmethod
    def options_are_unique(cls, options: list[str]) -> list[str]:
        if any(not option.strip() for option in options) or len(set(options)) != len(options):
            raise ValueError("word-recall options must be unique and nonblank")
        return options

    @field_validator("answer")
    @classmethod
    def answer_is_an_option(cls, answer: str, info: Any) -> str:
        options = info.data.get("options")
        if options is not None and answer not in options:
            raise ValueError("answer must be one of the options")
        return answer


class NumberTrailItem(_StrictContent):
    id: str = Field(min_length=1, max_length=32)
    label: str = Field(min_length=1, max_length=20)
    order: int = Field(ge=1)


class NumberTrailContent(_StrictContent):
    items: list[NumberTrailItem] = Field(min_length=4, max_length=8)
    hint: str = Field(min_length=1, max_length=200)
    explanation: str = Field(default="", min_length=0, max_length=200)

    @field_validator("items")
    @classmethod
    def orders_are_a_permutation(cls, items: list[NumberTrailItem]) -> list[NumberTrailItem]:
        ids = [item.id for item in items]
        labels = [item.label for item in items]
        orders = sorted(item.order for item in items)
        if len(set(ids)) != len(ids):
            raise ValueError("number ids must be unique")
        if len(set(labels)) != len(labels):
            raise ValueError("number labels must be unique")
        if any(not item.label.strip().isdigit() for item in items):
            raise ValueError("number labels must be digit strings")
        if orders != list(range(1, len(items) + 1)):
            raise ValueError("order values must be a unique permutation starting at 1")
        return items


class StoryOrderContent(_StrictContent):
    steps: list[str] = Field(min_length=3, max_length=5)
    hint: str = Field(min_length=1, max_length=200)
    explanation: str = Field(default="", min_length=0, max_length=200)

    @field_validator("steps")
    @classmethod
    def steps_are_nonblank(cls, steps: list[str]) -> list[str]:
        if any(not step.strip() for step in steps) or len(set(steps)) != len(steps):
            raise ValueError("story steps must be unique and nonblank")
        return steps


CONTENT_MODELS: dict[str, type[BaseModel]] = {
    "memory-match": MemoryMatchContent,
    "attention-sort": AttentionSortContent,
    "pattern-puzzle": PatternPuzzleContent,
    "word-recall": WordRecallContent,
    "number-trail": NumberTrailContent,
    "story-order": StoryOrderContent,
}

_RECENT_LLM_SIGNATURES: dict[tuple[str, str, str], list[frozenset[str]]] = {}


# ---------------------------------------------------------------------------
# Prompt and quality-control helpers
# ---------------------------------------------------------------------------


def _build_prompts(
    game_type: str,
    difficulty: str,
    language: str,
    avoid: list[str],
    model: type[BaseModel],
    pack: LanguagePack | None = None,
) -> tuple[str, str]:
    """Build prompts containing only safe, non-identifying request data."""
    selected_pack = pack or language_pack(language)
    context = build_context(game_type, difficulty, selected_pack.label, selected_pack)
    schema = json.dumps(model.model_json_schema(), sort_keys=True, separators=(",", ":"))
    system_prompt = (
        "Return only one JSON object that matches the supplied schema. "
        "Use simple, gentle, older-adult-friendly language with no time pressure, "
        "medical claims or personal details."
    )

    lines = prompt_lines(context)
    if selected_pack.code == "en":
        lines.append("Allowed COCO labels: " + ", ".join(all_thing_labels()))
        lines.append("Allowed COCO supercategories: " + ", ".join(thing_categories_by_supercategory()))
        lines.append("Allowed CLEVR colors: " + ", ".join(clevr_colors()))
        lines.append("Allowed CLEVR shapes: " + ", ".join(clevr_shapes()))
        lines.append("Allowed CLEVR materials: " + ", ".join(clevr_materials()))
        lines.append("Allowed CLEVR sizes: " + ", ".join(clevr_sizes()))
    else:
        lines.append("Allowed everyday words: " + ", ".join(selected_pack.labels))
    if avoid:
        lines.append("Avoid content keys: " + ", ".join(sorted(avoid)))
    lines.append("JSON schema: " + schema)
    return system_prompt, "\n".join(lines)


def _localize_content(game_type: str, content: dict[str, Any], pack: LanguagePack) -> dict[str, Any]:
    """Replace free text with vetted localized text before QC and delivery."""
    result = deepcopy(content)
    result["explanation"] = pack.explanations[game_type]
    if game_type in {"number-trail", "story-order"}:
        result["hint"] = pack.hints.get(game_type, pack.instructions[game_type])
    return result


def _content_is_licensed(
    game_type: str, content: dict[str, Any], pack: LanguagePack | None = None
) -> bool:
    """Reject content that wanders outside the allowed token vocabulary."""
    selected_pack = pack or language_pack("English")
    labels = set(selected_pack.labels)
    if game_type == "memory-match":
        return all(card["label"] in labels for card in content["cards"])
    if game_type == "attention-sort":
        grouped = selected_pack.object_groups
        target = content["target"]
        if target not in grouped:
            return False
        expected = set(grouped[target])
        return all(
            item["label"] in labels and (item["label"] in expected) == item["is_target"]
            for item in content["items"]
        )
    if game_type == "pattern-puzzle":
        allowed = set(selected_pack.pattern_tokens)
        values = [*content["sequence"], *content["options"], content["answer"]]
        return all(value and set(value.split()) <= allowed for value in values)
    if game_type == "word-recall":
        return (
            content["prompt"] in labels
            and all(option in labels for option in content["options"])
            and content["answer"] in labels
        )
    if game_type == "number-trail":
        return (
            all(item["label"].isdigit() for item in content["items"])
            and content["hint"] == selected_pack.hints["number-trail"]
        )
    if game_type == "story-order":
        joined = " ".join(content["steps"])
        return (
            content["hint"] == selected_pack.hints["story-order"]
            and any(label in joined for label in labels)
        )
    return False


def _matches_difficulty(game_type: str, difficulty: str, content: dict[str, Any]) -> bool:
    if game_type == "memory-match":
        return len(content["cards"]) == PAIR_COUNTS[difficulty] * 2
    if game_type == "attention-sort":
        return len(content["items"]) == ITEM_COUNTS[difficulty]
    if game_type == "pattern-puzzle":
        return len(content["sequence"]) == SEQUENCE_LENGTHS[difficulty]
    if game_type == "number-trail":
        return len(content["items"]) == NUMBER_COUNTS[difficulty]
    if game_type == "story-order":
        return len(content["steps"]) == STORY_STEP_COUNTS[difficulty]
    return True  # word-recall always has exactly three options


def _visible_content_values(game_type: str, content: dict[str, Any]) -> list[str]:
    if game_type == "memory-match":
        values: list[str] = [card["label"] for card in content["cards"]]
    elif game_type == "attention-sort":
        values = [content["target"], *(item["label"] for item in content["items"])]
    elif game_type == "pattern-puzzle":
        values = [*content["sequence"], *content["options"], content["answer"]]
    elif game_type == "word-recall":
        values = [content["prompt"], *content["options"], content["answer"]]
    elif game_type == "number-trail":
        values = []
    else:
        values = list(content["steps"])
    if "explanation" in content:
        values.append(content["explanation"])
    return [value.casefold() for value in values if isinstance(value, str) and value.strip()]


def _is_near_duplicate(
    game_type: str, difficulty: str, content: dict[str, Any], pack: LanguagePack
) -> bool:
    signature = frozenset(_visible_content_values(game_type, content))
    if not signature:
        return False
    cache_key = (game_type, difficulty, pack.label)
    for previous in _RECENT_LLM_SIGNATURES.get(cache_key, []):
        union = signature | previous
        if union and len(signature & previous) / len(union) >= NEAR_DUPLICATE_THRESHOLD:
            return True
    return False


def _remember_llm_content(
    game_type: str, difficulty: str, content: dict[str, Any], pack: LanguagePack
) -> None:
    cache_key = (game_type, difficulty, pack.label)
    signatures = _RECENT_LLM_SIGNATURES.setdefault(cache_key, [])
    signatures.append(frozenset(_visible_content_values(game_type, content)))
    del signatures[:-MAX_RECENT_LLM_SIGNATURES]


def _validate_llm_content(
    game_type: str,
    difficulty: str,
    raw_content: dict[str, Any],
    pack: LanguagePack,
    avoid: list[str],
) -> tuple[dict[str, Any], str] | None:
    """Single QC gate: invalid AI content never leaves this function."""
    try:
        model = CONTENT_MODELS[game_type]
        candidate = model.model_validate(raw_content).model_dump()
        candidate = model.model_validate(_localize_content(game_type, candidate, pack)).model_dump()
        if not _content_is_licensed(game_type, candidate, pack):
            return None
        if not _matches_difficulty(game_type, difficulty, candidate):
            return None
        if not content_safety.content_is_safe(game_type, candidate):
            return None
        if not content_safety.content_matches_language(game_type, candidate, pack):
            return None
        key = _content_key(game_type, candidate)
        if key in set(avoid):
            return None
        if _is_near_duplicate(game_type, difficulty, candidate, pack):
            return None
    except Exception:
        return None

    _remember_llm_content(game_type, difficulty, candidate, pack)
    return candidate, key


def _canonical_content(game_type: str, content: dict[str, Any]) -> Any:
    """Normalise content by removing random record ids."""
    explanation = content.get("explanation", "")
    if game_type == "memory-match":
        pairs: dict[str, list[str]] = {}
        for card in content["cards"]:
            pairs.setdefault(card["pair_id"], []).append(card["label"])
        return {"pairs": sorted(sorted(labels) for labels in pairs.values()), "explanation": explanation}

    if game_type == "attention-sort":
        return {
            "target": content["target"],
            "targets": sorted(i["label"] for i in content["items"] if i["is_target"]),
            "others": sorted(i["label"] for i in content["items"] if not i["is_target"]),
            "explanation": explanation,
        }

    if game_type == "pattern-puzzle":
        return {
            "sequence": content["sequence"],
            "options": sorted(content["options"]),
            "answer": content["answer"],
            "explanation": explanation,
        }

    if game_type == "word-recall":
        return {
            "prompt": content["prompt"],
            "options": sorted(content["options"]),
            "answer": content["answer"],
            "explanation": explanation,
        }

    if game_type == "number-trail":
        ordered = sorted(content["items"], key=lambda item: item["order"])
        return {
            "items": [[item["label"], item["order"]] for item in ordered],
            "explanation": explanation,
        }

    return {
        "steps": content["steps"],
        "hint": content["hint"],
        "explanation": explanation,
    }  # story-order


def _content_key(game_type: str, content: dict[str, Any]) -> str:
    canonical = {"game_type": game_type, "content": _canonical_content(game_type, content)}
    blob = json.dumps(canonical, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()[:32]


def _instructions(
    game_type: str, content: dict[str, Any], pack: LanguagePack | None = None
) -> str:
    selected_pack = pack or language_pack("English")
    instruction = selected_pack.instructions[game_type]
    if game_type == "attention-sort":
        return instruction.format(target=content["target"])
    return instruction


def _build_response(
    game_type: GameTypeLiteral,
    difficulty: DifficultyLiteral,
    content: dict[str, Any],
    source: str,
    key: str,
    pack: LanguagePack | None = None,
) -> ChallengeResponse:
    selected_pack = pack or language_pack("English")
    return ChallengeResponse(
        game_type=game_type,
        difficulty=difficulty,
        title=selected_pack.titles[game_type],
        instructions=_instructions(game_type, content, selected_pack),
        content=content,
        source=source,  # type: ignore[arg-type]
        content_key=key,
    )


# ---------------------------------------------------------------------------
# Deterministic fallbacks
# ---------------------------------------------------------------------------


def _seed_for(
    game_type: str,
    difficulty: str,
    language: str,
    avoid: list[str],
    attempt_index: int,
) -> int:
    seed_text = "|".join([game_type, difficulty, language, *sorted(avoid), str(attempt_index)])
    digest = hashlib.sha256(seed_text.encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big")


def _numbered(items: list[dict[str, Any]], prefix: str, rng: random.Random) -> list[dict[str, Any]]:
    rng.shuffle(items)
    for index, item in enumerate(items):
        item["id"] = f"{prefix}{index}"
    return items


def _fallback_memory_match(difficulty: str, rng: random.Random, pack: LanguagePack) -> dict[str, Any]:
    labels = [label for label in pack.labels if len(label) <= 16]
    chosen = rng.sample(labels, PAIR_COUNTS[difficulty])
    cards: list[dict[str, Any]] = []
    for pair_index, label in enumerate(chosen):
        cards.extend(
            {"id": "", "label": label, "pair_id": f"p{pair_index}"} for _ in range(2)
        )
    return {
        "cards": _numbered(cards, "c", rng),
        "explanation": pack.explanations["memory-match"],
    }


def _fallback_attention_sort(
    difficulty: str, rng: random.Random, pack: LanguagePack
) -> dict[str, Any]:
    grouped = pack.object_groups
    candidates = sorted(name for name, labels in grouped.items() if len(labels) >= 3)
    target = rng.choice(candidates)
    target_count = TARGET_ITEM_COUNTS[difficulty]
    targets = rng.sample(grouped[target], target_count)

    non_count = ITEM_COUNTS[difficulty] - target_count
    non_targets = rng.sample(
        [label for name, labels in grouped.items() if name != target for label in labels],
        non_count,
    )

    items: list[dict[str, Any]] = [
        {"id": "", "label": label, "is_target": True} for label in targets
    ]
    items.extend({"id": "", "label": label, "is_target": False} for label in non_targets)
    return {
        "target": target,
        "items": _numbered(items, "i", rng),
        "explanation": pack.explanations["attention-sort"],
    }


def _fallback_pattern_puzzle(
    difficulty: str, rng: random.Random, pack: LanguagePack
) -> dict[str, Any]:
    cycle_length = 2 if difficulty == "easy" else 3
    length = SEQUENCE_LENGTHS[difficulty]

    if rng.random() < 0.5:
        colour = rng.choice(tuple(pack.color_tokens.values()))
        shapes = tuple(pack.shape_tokens.values())
        cycle = [f"{colour} {shape}" for shape in rng.sample(shapes, cycle_length)]
        pool = [f"{colour} {shape}" for shape in shapes]
    else:
        shape = rng.choice(tuple(pack.shape_tokens.values()))
        colours = tuple(pack.color_tokens.values())
        cycle = [f"{colour} {shape}" for colour in rng.sample(colours, cycle_length)]
        pool = [f"{colour} {shape}" for colour in colours]

    sequence = [cycle[index % cycle_length] for index in range(length)]
    answer = sequence[length % cycle_length]
    distractors = rng.sample([item for item in pool if item != answer], 2)
    options = [answer, *distractors]
    rng.shuffle(options)
    return {
        "sequence": sequence,
        "options": options,
        "answer": answer,
        "explanation": pack.explanations["pattern-puzzle"],
    }


def _fallback_word_recall(rng: random.Random, pack: LanguagePack) -> dict[str, Any]:
    prompt, answer, explanation = rng.choice(pack.word_pairs)
    labels = set(pack.labels)
    if pack.code == "en":
        supercategories = supercategory_for_label()
        excluded = {
            prompt,
            answer,
            *(
                label
                for label, category in supercategories.items()
                if category in {supercategories.get(prompt), supercategories.get(answer)}
            ),
        }
    else:
        groups = {
            label: group for group, items in pack.object_groups.items() for label in items
        }
        excluded = {
            prompt,
            answer,
            *(label for label, group in groups.items() if group in {groups.get(prompt), groups.get(answer)}),
        }
    distractor_pool = sorted(labels - excluded)
    if len(distractor_pool) < 2:
        distractor_pool = sorted(labels - {prompt, answer})
    distractors = rng.sample(distractor_pool, 2)
    options = [answer, *distractors]
    rng.shuffle(options)
    return {
        "prompt": prompt,
        "options": options,
        "answer": answer,
        "explanation": explanation if pack.code == "en" else pack.explanations["word-recall"],
    }


def _fallback_number_trail(
    difficulty: str, rng: random.Random, pack: LanguagePack
) -> dict[str, Any]:
    count = NUMBER_COUNTS[difficulty]
    values = rng.sample(range(1, NUMBER_UPPER_BOUNDS[difficulty] + 1), count)
    items = [
        {"id": "", "label": nlp.native_digits(value, pack.code), "order": index + 1}
        for index, value in enumerate(sorted(values))
    ]
    return {
        "items": _numbered(items, "n", rng),
        "hint": pack.hints["number-trail"],
        "explanation": pack.explanations["number-trail"],
    }


def _fallback_story_order(
    difficulty: str, rng: random.Random, pack: LanguagePack
) -> dict[str, Any]:
    labels = set(pack.labels)
    if pack.code == "en":
        objects = [item for item in WASHABLE_STORY_OBJECTS if item in labels]
    else:
        objects = [item for item in pack.labels if len(item) <= 14][:12]
    obj = rng.choice(objects)
    all_steps = [template.format(object=obj) for template in pack.story_templates]
    count = STORY_STEP_COUNTS[difficulty]
    if count == 4:
        steps = [all_steps[0], all_steps[1], all_steps[2], all_steps[4]]
    else:
        steps = all_steps[:count]
    return {
        "steps": steps,
        "hint": pack.hints["story-order"],
        "explanation": pack.explanations["story-order"],
    }


def _fallback_content(
    game_type: str, difficulty: str, rng: random.Random, pack: LanguagePack
) -> dict[str, Any]:
    if game_type == "memory-match":
        return _fallback_memory_match(difficulty, rng, pack)
    if game_type == "attention-sort":
        return _fallback_attention_sort(difficulty, rng, pack)
    if game_type == "pattern-puzzle":
        return _fallback_pattern_puzzle(difficulty, rng, pack)
    if game_type == "word-recall":
        return _fallback_word_recall(rng, pack)
    if game_type == "number-trail":
        return _fallback_number_trail(difficulty, rng, pack)
    return _fallback_story_order(difficulty, rng, pack)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


async def generate_challenge(
    game_type: GameTypeLiteral,
    difficulty: DifficultyLiteral,
    language: str = "English",
    avoid: list[str] | None = None,
) -> ChallengeResponse:
    """Generate one validated, localized challenge for the requested game."""
    avoid = list(avoid or [])
    pack = language_pack(language)
    language_label = pack.label
    model = CONTENT_MODELS[game_type]
    system_prompt, user_prompt = _build_prompts(
        game_type, difficulty, language_label, avoid, model, pack
    )

    # One LLM attempt. The client itself may retry transient failures once, but
    # this service never makes a second request when content is rejected.
    llm_content = await llm_service.generate_json(system_prompt, user_prompt, model)
    if llm_content is not None:
        accepted = _validate_llm_content(game_type, difficulty, llm_content, pack, avoid)
        if accepted is not None:
            content, key = accepted
            return _build_response(game_type, difficulty, content, "llm", key, pack)

    previous_keys = set(avoid)
    last: tuple[dict[str, Any], str] | None = None
    for attempt_index in range(MAX_FALLBACK_ATTEMPTS):
        rng = random.Random(_seed_for(game_type, difficulty, language_label, avoid, attempt_index))
        content = model.model_validate(
            _fallback_content(game_type, difficulty, rng, pack)
        ).model_dump()
        key = _content_key(game_type, content)
        last = (content, key)
        if key not in previous_keys and content_safety.content_is_safe(game_type, content):
            return _build_response(game_type, difficulty, content, "fallback", key, pack)

    assert last is not None
    return _build_response(game_type, difficulty, last[0], "fallback", last[1], pack)
