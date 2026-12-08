"""Tests for deterministic, licensed game-challenge generation."""

import asyncio

import pytest
from pydantic import ValidationError

from app.config import get_settings
from app.services.dataset import thing_categories_by_supercategory
from app.services.game_generation import (
    CONTENT_MODELS,
    TITLES,
    _content_is_licensed,
    _content_key,
    generate_challenge,
)

GAME_TYPES = tuple(CONTENT_MODELS)


@pytest.fixture(autouse=True)
def provider_none(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep generation tests fully local and deterministic."""
    settings = get_settings()
    monkeypatch.setattr(settings, "llm_provider", "none")
    monkeypatch.setattr(settings, "llm_api_key", None)


def generate(game_type: str, difficulty: str = "medium", **kwargs):
    return asyncio.run(generate_challenge(game_type, difficulty, **kwargs))


@pytest.mark.parametrize("game_type", GAME_TYPES)
def test_generate_challenge_all_six_types_uses_fallback_and_valid_shape(game_type: str) -> None:
    challenge = generate(game_type, "medium")

    assert challenge.game_type == game_type
    assert challenge.difficulty == "medium"
    assert challenge.title == TITLES[game_type]
    assert challenge.instructions
    assert challenge.source == "fallback"
    assert len(challenge.content_key) == 32
    CONTENT_MODELS[game_type].model_validate(challenge.content)

    content = challenge.content
    if game_type == "memory-match":
        cards = content["cards"]
        assert len(cards) == 8
        assert len({card["id"] for card in cards}) == 8
        pair_counts: dict[str, int] = {}
        for card in cards:
            pair_counts[card["pair_id"]] = pair_counts.get(card["pair_id"], 0) + 1
        assert sorted(pair_counts.values()) == [2, 2, 2, 2]
    elif game_type == "attention-sort":
        items = content["items"]
        assert len(items) == 11
        assert content["target"] in thing_categories_by_supercategory()
        assert sum(1 for item in items if item["is_target"]) >= 2
        assert sum(1 for item in items if not item["is_target"]) >= 2
    elif game_type == "pattern-puzzle":
        assert len(content["sequence"]) == 5
        assert len(content["options"]) == 3
        assert content["answer"] in content["options"]
        assert content["explanation"]
    elif game_type == "word-recall":
        assert len(content["options"]) == 3
        assert content["answer"] in content["options"]
        assert content["prompt"] and content["explanation"]
    elif game_type == "number-trail":
        items = content["items"]
        assert len(items) == 6
        assert sorted(item["order"] for item in items) == list(range(1, 7))
        assert content["hint"] == "Put the numbers in order from smallest to largest."
    else:
        assert len(content["steps"]) == 4
        assert content["hint"] == "Put these everyday steps in the right order."


@pytest.mark.parametrize("difficulty, expected_pairs", [("easy", 3), ("medium", 4), ("hard", 5)])
def test_memory_match_difficulty_pair_counts(difficulty: str, expected_pairs: int) -> None:
    cards = generate("memory-match", difficulty).content["cards"]
    assert len(cards) == expected_pairs * 2
    assert len({card["pair_id"] for card in cards}) == expected_pairs


@pytest.mark.parametrize("difficulty, expected_items", [("easy", 8), ("medium", 11), ("hard", 14)])
def test_attention_sort_difficulty_item_counts(difficulty: str, expected_items: int) -> None:
    challenge = generate("attention-sort", difficulty)
    assert len(challenge.content["items"]) == expected_items


def test_challenge_is_deterministic_without_avoid() -> None:
    first = generate("pattern-puzzle", "hard", language="English")
    second = generate("pattern-puzzle", "hard", language="English")
    assert first.content == second.content
    assert first.content_key == second.content_key
    assert first.source == second.source == "fallback"


@pytest.mark.parametrize("game_type", GAME_TYPES)
def test_avoid_previous_content_key_changes_challenge(game_type: str) -> None:
    first = generate(game_type, "medium")
    second = generate(game_type, "medium", avoid=[first.content_key])
    assert second.content_key != first.content_key
    assert second.content != first.content


def test_content_key_ignores_random_record_ids() -> None:
    first = {
        "cards": [
            {"id": "c0", "label": "apple", "pair_id": "p0"},
            {"id": "c1", "label": "apple", "pair_id": "p0"},
            {"id": "c2", "label": "cup", "pair_id": "p1"},
            {"id": "c3", "label": "cup", "pair_id": "p1"},
            {"id": "c4", "label": "dog", "pair_id": "p2"},
            {"id": "c5", "label": "dog", "pair_id": "p2"},
        ]
    }
    second = {
        "cards": [
            {"id": "zz", "label": "dog", "pair_id": "q9"},
            {"id": "aa", "label": "apple", "pair_id": "q7"},
            {"id": "bb", "label": "cup", "pair_id": "q8"},
            {"id": "cc", "label": "dog", "pair_id": "q9"},
            {"id": "dd", "label": "apple", "pair_id": "q7"},
            {"id": "ee", "label": "cup", "pair_id": "q8"},
        ]
    }
    assert _content_key("memory-match", first) == _content_key("memory-match", second)


def test_content_schemas_reject_invalid_shapes() -> None:
    odd_cards = [
        {"id": f"c{i}", "label": "apple", "pair_id": "p0"} for i in range(5)
    ]
    with pytest.raises(ValidationError):
        CONTENT_MODELS["memory-match"].model_validate({"cards": odd_cards})

    with pytest.raises(ValidationError):
        CONTENT_MODELS["pattern-puzzle"].model_validate(
            {
                "sequence": ["red cube", "blue sphere", "red cube"],
                "options": ["red cube", "blue sphere", "green cube"],
                "answer": "yellow cube",
                "explanation": "Wrong answer",
            }
        )

    items = [{"id": f"i{i}", "label": f"item{i}", "is_target": i == 0} for i in range(8)]
    with pytest.raises(ValidationError):
        CONTENT_MODELS["attention-sort"].model_validate({"target": "animal", "items": items})

    with pytest.raises(ValidationError):
        CONTENT_MODELS["number-trail"].model_validate(
            {
                "items": [
                    {"id": "n0", "label": "1", "order": 1},
                    {"id": "n1", "label": "2", "order": 1},
                    {"id": "n2", "label": "3", "order": 3},
                    {"id": "n3", "label": "4", "order": 4},
                ],
                "hint": "Put the numbers in order from smallest to largest.",
            }
        )


def test_fallback_content_uses_only_licensed_tokens() -> None:
    for game_type in GAME_TYPES:
        challenge = generate(game_type, "easy")
        assert _content_is_licensed(game_type, challenge.content), game_type
