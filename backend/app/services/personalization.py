"""Privacy-safe prompt context for dynamic game generation.

Only non-identifying preferences are allowed here: the selected game, the
selected difficulty, the preferred language, and small curated sets of familiar
everyday objects, activities, household items and simple patterns. Profile
fields such as names, contact details, dates of birth, addresses, conditions,
diagnoses and care plans are never read by this module.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.services.language import LanguagePack, language_pack


@dataclass(frozen=True)
class PersonalizationContext:
    """The only patient-adjacent inputs shared with a language model."""

    game_type: str
    difficulty: str
    language: str
    language_code: str
    familiar_objects: tuple[str, ...]
    familiar_activities: tuple[str, ...]
    simple_patterns: tuple[str, ...]
    allowed_tokens: tuple[str, ...]
    native_name: str = ""
    direction: str = "ltr"
    script: str = "latin"
    support_level: str = "partial"


def _first(items: tuple[str, ...] | list[str], count: int) -> tuple[str, ...]:
    return tuple(sorted(set(items))[:count])


def build_context(
    game_type: str,
    difficulty: str,
    language: str | None,
    pack: LanguagePack | None = None,
) -> PersonalizationContext:
    """Build a minimal, safe context from permitted preferences only."""
    selected_pack = pack or language_pack(language)
    objects = _first(selected_pack.labels, 48)
    activities = tuple(
        template.replace("{object}", item)
        for template in selected_pack.story_templates[:3]
        for item in objects[:3]
    )
    return PersonalizationContext(
        game_type=game_type,
        difficulty=difficulty,
        language=selected_pack.label,
        language_code=selected_pack.code,
        native_name=selected_pack.native_name,
        direction=selected_pack.direction,
        script=selected_pack.script,
        support_level=selected_pack.support_level,
        familiar_objects=objects,
        familiar_activities=activities[:12],
        simple_patterns=selected_pack.pattern_tokens,
        allowed_tokens=tuple(
            sorted(
                {
                    *selected_pack.labels,
                    *selected_pack.color_tokens.values(),
                    *selected_pack.shape_tokens.values(),
                    *selected_pack.material_tokens.values(),
                    *selected_pack.size_tokens.values(),
                }
            )
        ),
    )


def prompt_lines(context: PersonalizationContext) -> list[str]:
    """Return prompt lines that contain no personal or clinical data."""
    return [
        f"Game type: {context.game_type}",
        f"Difficulty: {context.difficulty}",
        f"Language: {context.language}",
        f"Language code: {context.language_code}",
        f"Language display name: {context.native_name}",
        f"Writing direction: {context.direction}",
        f"Writing system: {context.script}",
        "Personalization is limited to language, game, difficulty and familiar everyday content.",
        "Familiar everyday objects: " + ", ".join(context.familiar_objects),
        "Familiar activities: " + ", ".join(context.familiar_activities),
        "Simple patterns: " + ", ".join(context.simple_patterns),
        "Allowed everyday tokens: " + ", ".join(context.allowed_tokens),
        "Use simple, gentle sentences and no time pressure.",
        "Never include names, contact details, dates of birth, addresses, diagnoses,",
        "clinical assumptions, medical advice or claims about assessment or treatment.",
    ]
