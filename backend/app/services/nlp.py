"""Modular, provider-independent NLP helpers.

This service intentionally uses the Python standard library. It provides real
evidence-based behaviour: Unicode-aware normalization, script detection,
language identification from characters and marker vocabulary, careful handling
of short text, and small curated synonym sets. It never assumes that arbitrary
input is the user's preferred language; the preference is only a weak prior
when evidence is ambiguous.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from app.services.language_registry import (
    SUPPORTED_LANGUAGE_CODES,
    canonicalize_language,
    language_definition,
)

# Zero-width and bidi controls can change the visual order of native-script
# text. They are removed for matching and rejected by content safety.
_FORMAT_CONTROLS = {
    "\u200b", "\u200c", "\u200d", "\u2060", "\ufeff",
    "\u202a", "\u202b", "\u202c", "\u202d", "\u202e",
    "\u2066", "\u2067", "\u2068", "\u2069",
}
_PUNCTUATION_MAP = str.maketrans(
    {
        "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u201b": "'",
        "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u201f": '"',
        "\u2013": "-", "\u2014": "-", "\u2015": "-", "\u2026": "...",
        "\u00a0": " ", "\u2007": " ", "\u202f": " ", "\u3000": " ",
    }
)
_WORD_RE = re.compile(r"[^\W\d_]+", re.UNICODE)
_CJK_CHAR_RE = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]")


@dataclass(frozen=True)
class LanguageIdentification:
    """Language guess with calibrated confidence and evidence."""

    code: str | None
    confidence: float
    method: str
    alternatives: tuple[tuple[str, float], ...] = ()


@dataclass(frozen=True)
class LanguageValidation:
    """Result of checking text against an expected language."""

    ok: bool
    reasons: tuple[str, ...]
    identification: LanguageIdentification


_SCRIPT_RANGES: tuple[tuple[str, int, int], ...] = (
    ("latin", 0x0041, 0x007A),
    ("latin", 0x00C0, 0x024F),
    ("devanagari", 0x0900, 0x097F),
    ("bengali", 0x0980, 0x09FF),
    ("gurmukhi", 0x0A00, 0x0A7F),
    ("gujarati", 0x0A80, 0x0AFF),
    ("odia", 0x0B00, 0x0B7F),
    ("tamil", 0x0B80, 0x0BFF),
    ("telugu", 0x0C00, 0x0C7F),
    ("kannada", 0x0C80, 0x0CFF),
    ("malayalam", 0x0D00, 0x0D7F),
    ("arabic", 0x0600, 0x06FF),
    ("arabic", 0x0750, 0x077F),
    ("arabic", 0x08A0, 0x08FF),
    ("kana", 0x3040, 0x30FF),
    ("han", 0x3400, 0x4DBF),
    ("han", 0x4E00, 0x9FFF),
    ("han", 0xF900, 0xFAFF),
)

_SCRIPT_TO_CODES: dict[str, tuple[str, ...]] = {
    "latin": ("en", "es", "fr", "de", "pt"),
    "devanagari": ("hi", "mr"),
    "bengali": ("bn",),
    "gurmukhi": ("pa",),
    "gujarati": ("gu",),
    "odia": ("or",),
    "tamil": ("ta",),
    "telugu": ("te",),
    "kannada": ("kn",),
    "malayalam": ("ml",),
    "arabic": ("ur", "ar"),
    "han": ("zh", "ja"),
    "kana": ("ja",),
}

_MARKERS: dict[str, frozenset[str]] = {
    "en": frozenset(
        "the a an and of to in is are with for choose put this each other cup bottle apple "
        "spoon fork car bus dog cat".split()
    ),
    "es": frozenset(
        "el la los las un una de del que con para esta este cada otro otros elige pon "
        "comprueba guarda taza botella cuchara tenedor manzana plátano coche autobús".split()
    ),
    "fr": frozenset(
        "le la les un une des du de que avec pour cette ces chaque autre autres choisissez "
        "rangez vérifie tasse bouteille cuillère fourchette pomme banane voiture bus".split()
    ),
    "de": frozenset(
        "der die das den dem des und ist sind mit für von zu bitte wähle lege tasse "
        "flasche löffel gabel apfel banane auto bus".split()
    ),
    "pt": frozenset(
        "o a os as de da do que com para esta este cada outro outros escolha coloque "
        "copo garrafa colher garfo maçã banana carro ônibus".split()
    ),
    "hi": frozenset("है है और को से में यह यहाँ चुनें रखें कप बोतल चम्मच काँटा सेब केला".split()),
    "mr": frozenset("आहे आणि किंवा मध्ये हे निवडा ठेवा कप बाटली चमचा काटा सफरचंद केळी".split()),
    "ur": frozenset("اور میں سے یہ چنیں رکھیں کپ بوتل چمچ کانٹا سیب کیلا".split()),
    "ar": frozenset("ال أن مع هذا اختر ضع كوب زجاجة ملعقة شوكة تفاحة موزة".split()),
    "zh": frozenset("的 和 在 是 这 每 选择 放入 杯子 瓶子 勺子 叉子 苹果 香蕉".split()),
    "ja": frozenset("の と は が を これ 選ぶ 置く コップ 瓶 スプーン フォーク りんご バナナ".split()),
}

_DIGIT_ZERO: dict[str, int] = {
    "hi": 0x0966, "mr": 0x0966, "bn": 0x09E6, "pa": 0x0A66,
    "gu": 0x0AE6, "or": 0x0B66, "ta": 0x0BE6, "te": 0x0C66,
    "kn": 0x0CE6, "ml": 0x0D66, "ar": 0x0660, "ur": 0x06F0,
}

_SYNONYMS: dict[str, dict[str, tuple[str, ...]]] = {
    "en": {
        "couch": ("sofa",), "sofa": ("couch",), "tv": ("television",),
        "television": ("tv",), "automobile": ("car",), "car": ("automobile",),
    },
    "es": {"coche": ("automóvil", "auto"), "automóvil": ("coche", "auto"), "auto": ("coche",)},
    "fr": {"voiture": ("auto",), "auto": ("voiture",)},
    "de": {"Auto": ("Wagen",), "Wagen": ("Auto",)},
    "pt": {"carro": ("automóvel",), "automóvel": ("carro",)},
    "hi": {"कप": ("कप ",), "बोतल": ("बॉटल",)},
    "ur": {"کپ": ("کپ ",), "بوتل": ("بوٹل",)},
}


def normalize_text(value: str, *, fold_case: bool = False) -> str:
    """Normalize Unicode without destroying native-script content."""
    text = unicodedata.normalize("NFC", value)
    text = "".join(char for char in text if char not in _FORMAT_CONTROLS)
    text = text.translate(_PUNCTUATION_MAP)
    text = re.sub(r"\s+", " ", text).strip()
    return text.casefold() if fold_case else text


def normalize_for_matching(value: str) -> str:
    """Compatibility normalization used only for comparisons, not display."""
    text = unicodedata.normalize("NFKC", value)
    text = "".join(char for char in text if char not in _FORMAT_CONTROLS)
    text = text.translate(_PUNCTUATION_MAP).casefold()
    return re.sub(r"\s+", " ", text).strip()


def has_format_controls(value: str) -> bool:
    """Return True when text contains hidden bidi/zero-width controls."""
    return any(char in _FORMAT_CONTROLS for char in value)


def script_counts(value: str) -> dict[str, int]:
    """Count letters by writing system in the supplied text."""
    counts: dict[str, int] = {}
    for char in value:
        if not char.isalpha():
            continue
        point = ord(char)
        for name, start, end in _SCRIPT_RANGES:
            if start <= point <= end:
                counts[name] = counts.get(name, 0) + 1
                break
    return counts


def dominant_script(value: str) -> str | None:
    """Return the most common script, or None when no letters are present."""
    counts = script_counts(value)
    if not counts:
        return None
    return sorted(counts.items(), key=lambda item: (-item[1], item[0]))[0][0]


def _segment_cjk(chunk: str, vocabulary: tuple[str, ...]) -> list[str]:
    """Longest-match segmentation, with single-character fallback."""
    vocab = sorted((normalize_for_matching(word) for word in vocabulary if word), key=len, reverse=True)
    tokens: list[str] = []
    index = 0
    while index < len(chunk):
        match = next((word for word in vocab if chunk.startswith(word, index)), None)
        if match:
            tokens.append(match)
            index += len(match)
            continue
        tokens.append(chunk[index])
        index += 1
    return tokens


def _is_token_character(char: str) -> bool:
    """Letters/numbers plus combining marks, but not punctuation or whitespace."""
    if char.isdigit() or char.isspace():
        return False
    return char.isalpha() or unicodedata.category(char).startswith("M")


def tokenize(value: str, vocabulary: tuple[str, ...] = ()) -> tuple[str, ...]:
    """Script-aware tokenizer that preserves native-script tokens.

    Python's ``\\w`` excludes many combining marks, which would incorrectly split
    Devanagari and other abugida words. Character-by-character grouping keeps
    native-script words intact.
    """
    text = normalize_for_matching(value)
    tokens: list[str] = []
    current: list[str] = []
    for char in [*text, " "]:
        if _is_token_character(char):
            current.append(char)
            continue
        if current:
            chunk = "".join(current)
            if _CJK_CHAR_RE.search(chunk):
                tokens.extend(_segment_cjk(chunk, vocabulary))
            else:
                tokens.append(chunk)
            current = []
    return tuple(token for token in tokens if token)


def _score_markers(tokens: tuple[str, ...], candidates: tuple[str, ...]) -> dict[str, float]:
    scores = {code: 0.0 for code in candidates}
    for code in candidates:
        markers = _MARKERS.get(code, frozenset())
        overlap = sum(1 for token in tokens if token in markers)
        scores[code] = overlap / max(1, len(tokens))
    return scores


def identify_language(value: str, preferred_code: str | None = None) -> LanguageIdentification:
    """Identify language from Unicode script and marker vocabulary.

    Short text is capped at moderate confidence. A saved preference can break a
    tie, but never overrides strong evidence for a different language.
    """
    text = normalize_for_matching(value)
    tokens = tokenize(text)
    if not text or not any(char.isalpha() for char in text):
        return LanguageIdentification(None, 0.0, "no-text")

    preferred = canonicalize_language(preferred_code)
    counts = script_counts(text)
    script = dominant_script(text)
    candidates = _SCRIPT_TO_CODES.get(script or "", ())
    if not candidates:
        return LanguageIdentification(None, 0.2, "unknown-script")

    scores = _score_markers(tokens, candidates)
    method = "script-and-markers"
    if script in {"han", "kana"}:
        code = "ja" if counts.get("kana", 0) else "zh"
        confidence = 0.95
        method = "kana" if counts.get("kana", 0) else "han-script"
    elif script == "arabic":
        urdu_chars = sum(text.count(char) for char in "ےڈڑںھ")
        arabic_chars = sum(text.count(char) for char in "ةظضغ")
        if urdu_chars > arabic_chars:
            code, confidence = "ur", 0.75
        elif arabic_chars > urdu_chars:
            code, confidence = "ar", 0.75
        else:
            code = max(candidates, key=lambda item: (scores[item], item == preferred))
            if scores[code] == 0:
                code = preferred if preferred in candidates else "ur"
                confidence = 0.45
                method = "preference-tiebreak"
            else:
                confidence = 0.65
    elif len(candidates) == 1:
        code = candidates[0]
        confidence = 0.94
    else:
        ranked = sorted(candidates, key=lambda item: (-scores[item], item != preferred, item))
        code = ranked[0]
        best = scores[code]
        runner_up = scores[ranked[1]] if len(ranked) > 1 else 0.0
        if best == 0:
            code = preferred if preferred in candidates else code
            confidence = 0.4
            method = "preference-tiebreak"
        elif best == runner_up:
            confidence = 0.55
            method = "marker-tie"
        else:
            confidence = min(0.9, 0.55 + (best - runner_up) * 2)
    # Devanagari and Arabic need a little marker evidence for higher confidence.
    if script in {"devanagari", "arabic"} and method not in {"preference-tiebreak"}:
        confidence = min(confidence, 0.82 if scores.get(code, 0) else 0.6)

    if preferred and preferred != code:
        # A strong prior can only help when the evidence is weak or ambiguous.
        if confidence < 0.6 and language_definition(preferred).script == script:
            code = preferred
            confidence = min(0.7, confidence + 0.2)
            method = "preference-supported"

    if len(tokens) <= 3:
        confidence = min(confidence, 0.6 if len(tokens) > 1 else 0.45)
        method = f"{method}-short"

    alternatives = tuple(
        (candidate, round(score, 3))
        for candidate, score in sorted(scores.items(), key=lambda item: -item[1])[:3]
        if candidate != code
    )
    return LanguageIdentification(code, round(max(0.0, min(confidence, 0.99)), 3), method, alternatives)


def validate_language_text(
    value: str,
    expected_code: str,
    *,
    vocabulary: tuple[str, ...] = (),
    minimum_confidence: float = 0.7,
) -> LanguageValidation:
    """Validate content against an expected language and optional vocabulary."""
    expected = canonicalize_language(expected_code) or "en"
    reasons: list[str] = []
    text = normalize_text(value)
    if not text.strip():
        return LanguageValidation(False, ("empty-text",), LanguageIdentification(None, 0.0, "no-text"))
    if has_format_controls(value):
        reasons.append("format-controls")

    expected_script = language_definition(expected).script
    observed = dominant_script(text)
    if observed and observed != expected_script and not (
        expected_script == "han" and observed == "kana"
    ):
        reasons.append(f"script-mismatch:{observed}")

    identification = identify_language(text, expected)
    if (
        identification.code
        and identification.code != expected
        and identification.confidence >= minimum_confidence
    ):
        reasons.append(f"language-mismatch:{identification.code}")

    if vocabulary:
        allowed = {normalize_for_matching(item) for item in vocabulary}
        tokens = tokenize(text, vocabulary)
        unknown = [token for token in tokens if token not in allowed]
        if unknown:
            reasons.append("unknown-vocabulary")
    return LanguageValidation(not reasons, tuple(reasons), identification)


def native_digits(value: int, code: str) -> str:
    """Render a positive integer with the script's decimal digits when known."""
    canonical = canonicalize_language(code) or "en"
    zero = _DIGIT_ZERO.get(canonical)
    if zero is None or value < 0:
        return str(value)
    return "".join(chr(zero + int(digit)) for digit in str(value))


def equivalent_terms(word: str, code: str) -> frozenset[str]:
    """Return curated equivalent spellings for one language where reliable."""
    canonical = canonicalize_language(code) or "en"
    cleaned = normalize_for_matching(word)
    variants = {cleaned}
    for source, alternatives in _SYNONYMS.get(canonical, {}).items():
        if cleaned == normalize_for_matching(source):
            variants.update(normalize_for_matching(item) for item in alternatives)
    return frozenset(variants)


def answers_match(candidate: str, expected: str, code: str) -> bool:
    """Compare answers with Unicode normalization and careful synonyms."""
    return bool(equivalent_terms(candidate, code) & equivalent_terms(expected, code))


def language_summary(value: str, preferred_code: str | None = None) -> dict[str, object]:
    """Serializable NLP summary used by the optional API endpoint."""
    definition = language_definition(preferred_code or "en")
    identification = identify_language(value, definition.code)
    detected = (
        language_definition(identification.code).label if identification.code in SUPPORTED_LANGUAGE_CODES else None
    )
    return {
        "normalized": normalize_text(value),
        "tokens": list(tokenize(value)),
        "script": dominant_script(value),
        "detected_code": identification.code,
        "detected_label": detected,
        "confidence": identification.confidence,
        "method": identification.method,
        "alternatives": [
            {"code": code, "confidence": confidence}
            for code, confidence in identification.alternatives
        ],
    }
