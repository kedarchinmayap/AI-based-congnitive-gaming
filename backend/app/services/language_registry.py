"""Central registry for every language the application can select.

A language definition is metadata only: it does not promise that every game has
curated content. ``support_level`` is included so documentation and the UI can
distinguish a fully reviewed language from one that is still partial.

The registry is deliberately independent of LLM providers, persistence and the
game-generation code so a new language can be added in one place.
"""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass


@dataclass(frozen=True)
class LanguageDefinition:
    """Stable metadata for one selectable language."""

    code: str
    label: str
    native_name: str
    direction: str
    script: str
    aliases: frozenset[str]
    support_level: str = "partial"


def _definition(
    code: str,
    label: str,
    native_name: str,
    direction: str,
    script: str,
    aliases: tuple[str, ...],
    support_level: str = "partial",
) -> LanguageDefinition:
    cleaned = {code.casefold(), label.casefold(), native_name.casefold(), *aliases}
    return LanguageDefinition(
        code=code,
        label=label,
        native_name=native_name,
        direction=direction,
        script=script,
        aliases=frozenset(item.strip().casefold() for item in cleaned if item.strip()),
        support_level=support_level,
    )


LANGUAGE_REGISTRY: tuple[LanguageDefinition, ...] = (
    _definition("en", "English", "English", "ltr", "latin", ("eng", "inglés", "ingles"), "curated"),
    _definition("hi", "Hindi", "हिन्दी", "ltr", "devanagari", ("hindi", "हिंदी"), "partial"),
    _definition("kn", "Kannada", "ಕನ್ನಡ", "ltr", "kannada", ("kannada",), "partial"),
    _definition("te", "Telugu", "తెలుగు", "ltr", "telugu", ("telugu",), "partial"),
    _definition("ta", "Tamil", "தமிழ்", "ltr", "tamil", ("tamil",), "partial"),
    _definition("ml", "Malayalam", "മലയാളം", "ltr", "malayalam", ("malayalam",), "partial"),
    _definition("bn", "Bengali", "বাংলা", "ltr", "bengali", ("bengali", "bangla", "বাঙালি"), "partial"),
    _definition("mr", "Marathi", "मराठी", "ltr", "devanagari", ("marathi",), "partial"),
    _definition("gu", "Gujarati", "ગુજરાતી", "ltr", "gujarati", ("gujarati",), "partial"),
    _definition("pa", "Punjabi", "ਪੰਜਾਬੀ", "ltr", "gurmukhi", ("punjabi", "panjabi"), "partial"),
    _definition("ur", "Urdu", "اردو", "rtl", "arabic", ("urdu",), "partial"),
    _definition("or", "Odia", "ଓଡ଼ିଆ", "ltr", "odia", ("odia", "oriya", "ଓଡିଆ"), "partial"),
    _definition("es", "Spanish", "Español", "ltr", "latin", ("esp", "spanish", "español", "espanol"), "curated"),
    _definition("fr", "French", "Français", "ltr", "latin", ("fra", "french", "français", "francais"), "curated"),
    _definition("de", "German", "Deutsch", "ltr", "latin", ("deu", "german", "deutsch"), "partial"),
    _definition("pt", "Portuguese", "Português", "ltr", "latin", ("por", "portuguese", "português", "portugues"), "partial"),
    _definition("ar", "Arabic", "العربية", "rtl", "arabic", ("ara", "arabic", "العربية"), "partial"),
    _definition("zh", "Chinese", "中文", "ltr", "han", ("chi", "chinese", "zh-cn", " Mandarin"), "partial"),
    _definition("ja", "Japanese", "日本語", "ltr", "kana", ("jpn", "japanese", "日本語"), "partial"),
)

DEFAULT_LANGUAGE_CODE = "en"
SUPPORTED_LANGUAGE_CODES: tuple[str, ...] = tuple(item.code for item in LANGUAGE_REGISTRY)
SUPPORTED_LANGUAGE_LABELS: tuple[str, ...] = tuple(item.label for item in LANGUAGE_REGISTRY)

_BY_CODE: dict[str, LanguageDefinition] = {item.code: item for item in LANGUAGE_REGISTRY}
_BY_ALIAS: dict[str, LanguageDefinition] = {}
for _item in LANGUAGE_REGISTRY:
    for _alias in _item.aliases:
        _BY_ALIAS[_alias] = _item


def supported_language_codes() -> tuple[str, ...]:
    """Return all registered language codes."""
    return SUPPORTED_LANGUAGE_CODES


def normalize_language_value(value: str | None) -> str:
    """Normalize a stored value or user selection for registry lookup."""
    if not value:
        return ""
    text = unicodedata.normalize("NFKC", value).strip()
    text = text.replace("_", "-").casefold()
    while "  " in text:
        text = text.replace("  ", " ")
    return text


def canonicalize_language(value: str | None) -> str | None:
    """Return the registered code for a code, label, native name or alias."""
    cleaned = normalize_language_value(value)
    if not cleaned:
        return None
    if cleaned in _BY_CODE:
        return cleaned
    if cleaned in _BY_ALIAS:
        return _BY_ALIAS[cleaned].code
    # Common locale forms such as ``en-GB`` or ``pt-BR``.
    base = cleaned.split("-", 1)[0]
    if base in _BY_CODE:
        return base
    return None


def is_supported_language(value: str | None) -> bool:
    """Return True when a preference can be resolved to a registered code."""
    return canonicalize_language(value) is not None


def language_definition(value: str | None) -> LanguageDefinition:
    """Resolve metadata, safely falling back to English."""
    code = canonicalize_language(value) or DEFAULT_LANGUAGE_CODE
    return _BY_CODE[code]


def language_metadata() -> tuple[dict[str, str], ...]:
    """Serializable metadata for API clients and language pickers."""
    return tuple(
        {
            "code": item.code,
            "label": item.label,
            "native_name": item.native_name,
            "direction": item.direction,
            "script": item.script,
            "support_level": item.support_level,
        }
        for item in LANGUAGE_REGISTRY
    )
