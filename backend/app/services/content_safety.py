"""Gentle-content checks applied to every generated challenge.

These checks are deliberately conservative. They look for personal identifiers,
clinical claims, fear or time pressure, and language mismatches. They are not a
clinical assessment; they only decide whether AI content is suitable to show in
a cognitive stimulation game.
"""

from __future__ import annotations

import re
from typing import Any

from app.services import nlp
from app.services.language import LanguagePack

_EMAIL = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")
_PHONE = re.compile(r"(?<!\d)(?:\+?\d[\d\s().-]{7,}\d)(?!\d)")
_DATE = re.compile(
    r"\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}"
    r"|(?:january|february|march|april|may|june|july|august|september|october|november|december)"
    r"\s+\d{1,2})\b",
    re.IGNORECASE,
)
_ADDRESS = re.compile(
    r"\b\d{1,5}\s+[\w.'-]+\s+(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|boulevard|blvd)\b",
    re.IGNORECASE,
)

_CLINICAL_TERMS = (
    "dementia",
    "alzheimer",
    "diagnosis",
    "diagnose",
    "cognitive recovery",
    "memory loss",
    "memory impairment",
    "therapy",
    "treatment",
    "medication",
    "clinical",
    "cure",
    "severity",
    "disease stage",
    "brain training",
    "demencia",
    "alzhéimer",
    "alzheimer",
    "diagnóstico",
    "diagnostico",
    "pérdida de memoria",
    "tratamiento",
    "terapia",
    "recuperación",
    "severidad",
    "démence",
    "perte de mémoire",
    "traitement",
    "thérapie",
    "récupération",
    "sévérité",
    "demenz", "diagnose", "gedächtnisverlust", "behandlung",
    "demência", "diagnóstico", "perda de memória", "tratamento",
    "भय", "निदान", "स्मृति हानि", "उपचार",
    "تشخیص", "بیماری", "دوا", "علاج",
    "诊断", "治疗", "記憶喪失", "治療",
)

_PRESSURE_TERMS = (
    "hurry",
    "rush",
    "quickly",
    "speed",
    "timed",
    "deadline",
    "must answer",
    "fail",
    "failure",
    "bad memory",
    "poor result",
    "score",
    "afraid",
    "frightening",
    "emergency",
    "urgent",
    "pronto",
    "rápido",
    "deprisa",
    "urgente",
    "fallo",
    "fallar",
    "miedo",
    "vite",
    "rapide",
    "urgence",
    "échec",
    "peur",
    "eile", "schnell", "versagen", "angst", "dringend",
    "rápido", "urgente", "falha", "medo", "depressa",
    "जल्दी", "तेज़ी", "असफल", "डर",
    "جلدی", "ناکامی", "خوف", "فوری",
    "紧急", "失败", "害怕", "快速",
    "急いで", "失敗", "怖い", "早く",
)

_SPANISH_MARKERS = {
    "el",
    "la",
    "los",
    "las",
    "un",
    "una",
    "de",
    "del",
    "que",
    "con",
    "para",
    "esta",
    "este",
    "cada",
    "otro",
    "otros",
    "tómate",
    "elige",
    "pon",
    "comprueba",
    "guarda",
    "tapas",
    "cuchara",
    "tenedor",
    "manzana",
    "plátano",
    "botella",
}

_FRENCH_MARKERS = {
    "le",
    "la",
    "les",
    "un",
    "une",
    "des",
    "du",
    "de",
    "que",
    "avec",
    "pour",
    "cette",
    "ces",
    "chaque",
    "autre",
    "autres",
    "choisissez",
    "rangez",
    "vérifie",
    "range",
    "tasse",
    "cuillère",
    "fourchette",
    "bouteille",
    "pomme",
    "banane",
}

_WORD_RE = re.compile(r"[^\W\d_]+", re.UNICODE)


def _language_tokens(pack: LanguagePack) -> set[str]:
    """All tokens appearing in a pack's vetted, localized text.

    The pack's own strings are supplied as a segmentation vocabulary so CJK
    text is split into meaningful units instead of individual characters.
    """
    texts = [
        *pack.labels,
        *pack.object_groups,
        *pack.pattern_tokens,
        *pack.titles.values(),
        *pack.instructions.values(),
        *pack.hints.values(),
        *pack.explanations.values(),
        *pack.story_templates,
        *(word for pair in pack.word_pairs for word in pair),
    ]
    vocabulary = tuple(texts)
    tokens: set[str] = set()
    for text in texts:
        tokens.update(nlp.tokenize(text, vocabulary))
    return tokens


def _fields_to_scan(game_type: str, content: dict[str, Any]) -> list[Any]:
    """Return text that may be shown to the patient, excluding digit labels."""
    if game_type == "memory-match":
        fields: list[Any] = [card.get("label", "") for card in content.get("cards", [])]
    elif game_type == "attention-sort":
        fields = [content.get("target", "")]
        fields.extend(item.get("label", "") for item in content.get("items", []))
    elif game_type == "pattern-puzzle":
        fields = [
            *content.get("sequence", []),
            *content.get("options", []),
            content.get("answer", ""),
            content.get("explanation", ""),
        ]
    elif game_type == "word-recall":
        fields = [
            content.get("prompt", ""),
            *content.get("options", []),
            content.get("answer", ""),
            content.get("explanation", ""),
        ]
    elif game_type == "number-trail":
        fields = [content.get("hint", "")]
    elif game_type == "story-order":
        fields = [*content.get("steps", []), content.get("hint", "")]
    else:
        return []
    if "explanation" in content:
        fields.append(content["explanation"])
    return fields


def text_is_safe(value: Any) -> bool:
    """Return True for short, non-identifying, non-clinical, gentle text."""
    if not isinstance(value, str):
        return False
    if nlp.has_format_controls(value):
        return False
    text = nlp.normalize_text(value)
    if not text or len(text) > 240:
        return False
    folded = nlp.normalize_for_matching(text)
    if _EMAIL.search(text) or _PHONE.search(text) or _DATE.search(text) or _ADDRESS.search(text):
        return False
    if any(nlp.normalize_for_matching(term) in folded for term in _CLINICAL_TERMS):
        return False
    if any(nlp.normalize_for_matching(term) in folded for term in _PRESSURE_TERMS):
        return False
    return True


def content_is_safe(game_type: str, content: dict[str, Any]) -> bool:
    """Check all patient-visible text in one validated content object."""
    return all(text_is_safe(field) for field in _fields_to_scan(game_type, content))


def text_matches_language(value: str, pack: LanguagePack) -> bool:
    """Reject obvious language mixing in AI-supplied free text.

    Pack vocabulary is the primary evidence because generated content is built
    from small curated lists. When text is outside that vocabulary, the NLP
    service must still identify the same language with reasonable confidence.
    """
    if not isinstance(value, str) or not value.strip() or nlp.has_format_controls(value):
        return False
    text = nlp.normalize_text(value)
    vocabulary = tuple(_language_tokens(pack))
    tokens = nlp.tokenize(text, vocabulary)
    if not tokens:
        return False

    if pack.code == "en" and set(tokens) & (_SPANISH_MARKERS | _FRENCH_MARKERS):
        return False

    allowed = set(vocabulary) | _SPANISH_MARKERS | _FRENCH_MARKERS
    if set(tokens) <= allowed:
        return True

    identification = nlp.identify_language(text, pack.code)
    if identification.code != pack.code or identification.confidence < 0.6:
        return False
    observed = nlp.dominant_script(text)
    if observed and observed != pack.script and not (pack.script == "han" and observed == "kana"):
        return False
    return True


def content_matches_language(game_type: str, content: dict[str, Any], pack: LanguagePack) -> bool:
    """Check only patient-visible text; digit labels are language-neutral."""
    fields = [field for field in _fields_to_scan(game_type, content) if isinstance(field, str)]
    if game_type == "number-trail":
        fields = [content.get("hint", "")]
    return all(text_matches_language(field, pack) for field in fields)
