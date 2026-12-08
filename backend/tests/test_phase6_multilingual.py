"""Phase 6 tests for the 19-language registry, NLP helpers and localized games."""

from __future__ import annotations

import asyncio
from fastapi.testclient import TestClient

from app.services import content_safety, nlp
from app.services.game_generation import CONTENT_MODELS, generate_challenge
from app.services.language import language_pack, supported_language_codes
from app.services.language_registry import (
    LANGUAGE_REGISTRY,
    canonicalize_language,
    is_supported_language,
    language_metadata,
)

from .test_auth import register

EXPECTED_CODES = {
    "en", "hi", "kn", "te", "ta", "ml", "bn", "mr", "gu", "pa",
    "ur", "or", "es", "fr", "de", "pt", "ar", "zh", "ja",
}


def test_registry_contains_nineteen_languages_with_native_names() -> None:
    assert {item.code for item in LANGUAGE_REGISTRY} == EXPECTED_CODES
    assert len(LANGUAGE_REGISTRY) == 19
    assert set(supported_language_codes()) == EXPECTED_CODES
    by_code = {item.code: item for item in LANGUAGE_REGISTRY}
    assert by_code["hi"].native_name == "हिन्दी"
    assert by_code["ur"].native_name == "اردو"
    assert by_code["ja"].native_name == "日本語"
    assert by_code["ur"].direction == "rtl"
    assert by_code["ar"].direction == "rtl"
    assert all(item.direction in {"ltr", "rtl"} for item in LANGUAGE_REGISTRY)
    assert all(item.native_name and item.label for item in LANGUAGE_REGISTRY)


def test_language_aliases_and_unknown_values() -> None:
    assert canonicalize_language("English") == "en"
    assert canonicalize_language("en-GB") == "en"
    assert canonicalize_language("हिन्दी") == "hi"
    assert canonicalize_language("Deutsch") == "de"
    assert canonicalize_language("Klingon") is None
    assert is_supported_language("Français")
    assert not is_supported_language("not-a-language")


def test_language_metadata_endpoint_returns_native_names(client: TestClient) -> None:
    response = client.get("/api/languages")
    assert response.status_code == 200
    body = response.json()
    assert body["default_code"] == "en"
    assert len(body["languages"]) == 19
    assert any(item["native_name"] == "தமிழ்" for item in body["languages"])
    assert all(set(item) == {"code", "label", "native_name", "direction", "script", "support_level"} for item in body["languages"])
    assert len(language_metadata()) == 19


def test_backend_validates_language_codes(client: TestClient) -> None:
    assert register(client, preferred_language="Klingon").status_code == 422
    assert register(client, preferred_language="de").status_code == 201
    assert client.patch("/api/profile", json={"preferred_language": "Klingon"}).status_code == 422
    assert client.patch("/api/profile", json={"preferred_language": "ur"}).status_code == 200
    assert (
        client.post(
            "/api/games/challenges",
            json={"game_type": "memory-match", "difficulty": "easy", "language": "Klingon"},
        ).status_code
        == 422
    )


def test_text_normalization_is_unicode_aware_and_preserves_script() -> None:
    assert nlp.normalize_text("  नमस्ते\u200b  विश्व  ") == "नमस्ते विश्व"
    assert nlp.normalize_for_matching("ＡＢＣ") == "abc"
    assert nlp.normalize_for_matching("“cup”") == '"cup"'
    assert nlp.has_format_controls("كوب\u202e")
    assert nlp.tokenize("नमस्ते, कप और बोतल") == ("नमस्ते", "कप", "और", "बोतल")


def test_language_identification_uses_real_evidence() -> None:
    hindi = nlp.identify_language("कृपया कप और बोतल रखें।")
    arabic = nlp.identify_language("من فضلك ضع الكوب والزجاجة.", "ur")
    japanese = nlp.identify_language("コップと瓶を置いてください。", "zh")
    chinese = nlp.identify_language("请把杯子和瓶子放好。", "ja")
    short = nlp.identify_language("कप", "hi")

    assert hindi.code == "hi"
    assert arabic.code == "ar"
    assert japanese.code == "ja"
    assert chinese.code == "zh"
    assert short.code == "hi" and short.confidence <= 0.45
    assert nlp.identify_language("compact disc", "hi").code != "hi"


def test_language_validation_rejects_mismatch_and_controls() -> None:
    valid = nlp.validate_language_text("كوب وزجاجة", "ar")
    assert valid.ok

    wrong = nlp.validate_language_text("The cup and the bottle", "hi")
    assert not wrong.ok
    assert any(reason.startswith("script-mismatch") for reason in wrong.reasons)

    controlled = nlp.validate_language_text("कप\u202e", "hi")
    assert not controlled.ok
    assert "format-controls" in controlled.reasons


def test_native_numeral_rendering_preserves_numeric_order() -> None:
    assert nlp.native_digits(123, "hi") == "१२३"
    assert nlp.native_digits(123, "ar") == "١٢٣"
    assert nlp.native_digits(123, "ur") == "۱۲۳"
    challenge = asyncio.run(generate_challenge("number-trail", "medium", language="ar"))
    items = challenge.content["items"]
    assert all(item["label"].isdigit() for item in items)
    # Items are deliberately shuffled for play; ``order`` carries the correct
    # ascending sequence and must remain a complete 1..N ranking.
    assert sorted(item["order"] for item in items) == list(range(1, len(items) + 1))
    ordered = sorted(items, key=lambda item: item["order"])
    assert ordered == sorted(ordered, key=lambda item: int(item["label"]))


def test_curated_synonyms_are_language_specific() -> None:
    assert nlp.answers_match("sofa", "couch", "en")
    assert nlp.answers_match("ＣＯＵＣＨ", "couch", "en")
    assert not nlp.answers_match("sofa", "couch", "es")
    assert "automóvil" in nlp.equivalent_terms("coche", "es")


def test_all_registered_languages_generate_safe_localized_challenges() -> None:
    for code in supported_language_codes():
        pack = language_pack(code)
        assert pack.code == code
        for game_type in CONTENT_MODELS:
            challenge = asyncio.run(generate_challenge(game_type, "hard", language=code))
            assert challenge.source == "fallback"
            assert challenge.title == pack.titles[game_type]
            assert content_safety.content_matches_language(game_type, challenge.content, pack), (code, game_type)
            assert content_safety.content_is_safe(game_type, challenge.content), (code, game_type)


def test_security_checks_reject_hidden_bidi_controls() -> None:
    assert not content_safety.text_is_safe("كوب\u202e")


def test_nlp_endpoints_require_auth(client: TestClient) -> None:
    payload = {"text": "नमस्ते", "preferred_language": "hi"}
    assert client.post("/api/nlp/identify", json=payload).status_code == 401
    assert client.post(
        "/api/nlp/validate", json={"text": "नमस्ते", "expected_language": "hi"}
    ).status_code == 401

    register(client, preferred_language="hi")
    identified = client.post("/api/nlp/identify", json=payload)
    assert identified.status_code == 200
    assert identified.json()["detected_code"] == "hi"
    assert "नमस्ते" in identified.json()["tokens"]

    validated = client.post(
        "/api/nlp/validate",
        json={"text": "कप और बोतल", "expected_language": "hi"},
    )
    assert validated.status_code == 200
    assert validated.json()["ok"] is True
