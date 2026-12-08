"""Phase 5 tests for multilingual, safe and privacy-preserving generation."""

from __future__ import annotations

import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.config import get_settings
from app.services import content_safety, game_generation
from app.services import llm as llm_service
from app.services.language import SUPPORTED_LANGUAGES, language_pack
from app.services.llm import clear_request_cache

from .test_auth import register
from .test_game_llm import openai_settings, patch_client  # noqa: F401 - imported fixtures

GAME_TYPES = tuple(game_generation.CONTENT_MODELS)


def generate(game_type: str, difficulty: str = "medium", **kwargs):
    return asyncio.run(game_generation.generate_challenge(game_type, difficulty, **kwargs))


@pytest.mark.parametrize("language", SUPPORTED_LANGUAGES)
@pytest.mark.parametrize("game_type", GAME_TYPES)
def test_fallback_challenges_are_localized_for_all_games(game_type: str, language: str) -> None:
    pack = language_pack(language)
    challenge = generate(game_type, "medium", language=language)

    assert challenge.source == "fallback"
    assert challenge.title == pack.titles[game_type]
    assert challenge.instructions
    if game_type == "word-recall":
        # English fallbacks use the specific curated pair explanation; other
        # languages use the pack-level explanation.
        assert challenge.content["explanation"] in {
            pack.explanations[game_type],
            *(pair[2] for pair in pack.word_pairs),
        }
    else:
        assert challenge.content["explanation"] == pack.explanations[game_type]
    if game_type in {"number-trail", "story-order"}:
        assert challenge.content["hint"] == pack.hints[game_type]
    assert content_safety.content_matches_language(game_type, challenge.content, pack)
    assert content_safety.content_is_safe(game_type, challenge.content)


@pytest.mark.parametrize("game_type", GAME_TYPES)
def test_valid_llm_content_is_accepted_for_all_six_games(
    game_type: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "llm_provider", "none")
    fallback = generate(game_type, "medium")
    game_generation._RECENT_LLM_SIGNATURES.clear()

    async def fake_generate_json(system_prompt, user_prompt, response_model):
        return fallback.content

    monkeypatch.setattr(llm_service, "generate_json", fake_generate_json)
    challenge = generate(game_type, "medium")

    assert challenge.source == "llm"
    assert challenge.game_type == game_type
    assert challenge.content["explanation"]
    game_generation.CONTENT_MODELS[game_type].model_validate(challenge.content)


def test_llm_content_with_clinical_claim_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    unsafe = {
        "steps": ["Get the cup.", "A diagnosis comes next.", "Dry the cup."],
        "hint": game_generation.HINT_STORY_ORDER,
        "explanation": "Everyday tasks work best one step at a time.",
    }

    async def fake_generate_json(system_prompt, user_prompt, response_model):
        return unsafe

    monkeypatch.setattr(llm_service, "generate_json", fake_generate_json)
    challenge = generate("story-order", "easy")
    assert challenge.source == "fallback"
    assert challenge.content["hint"] == game_generation.HINT_STORY_ORDER


def test_llm_content_with_duplicate_options_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    invalid = {
        "sequence": ["red cube", "blue sphere", "red cube"],
        "options": ["red cube", "red cube", "green cube"],
        "answer": "red cube",
        "explanation": "The pattern repeats in a regular, gentle sequence.",
    }

    async def fake_generate_json(system_prompt, user_prompt, response_model):
        return invalid

    monkeypatch.setattr(llm_service, "generate_json", fake_generate_json)
    assert generate("pattern-puzzle", "easy").source == "fallback"


def test_llm_content_in_wrong_language_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    english = {
        "prompt": "cup",
        "options": ["bottle", "spoon", "fork"],
        "answer": "bottle",
        "explanation": "A cup and a bottle both hold drinks.",
    }

    async def fake_generate_json(system_prompt, user_prompt, response_model):
        return english

    monkeypatch.setattr(llm_service, "generate_json", fake_generate_json)
    challenge = generate("word-recall", "easy", language="Spanish")
    assert challenge.source == "fallback"
    pack = language_pack("Spanish")
    assert challenge.content["prompt"] in pack.labels


def test_near_duplicate_llm_content_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = {
        "cards": [
            {"id": f"c{pair}{copy}", "label": label, "pair_id": f"p{pair}"}
            for pair, label in enumerate(("apple", "banana", "cup"))
            for copy in range(2)
        ]
    }

    async def fake_generate_json(system_prompt, user_prompt, response_model):
        return payload

    monkeypatch.setattr(llm_service, "generate_json", fake_generate_json)
    first = generate("memory-match", "easy")
    second = generate("memory-match", "easy")

    assert first.source == "llm"
    assert second.source == "fallback"


def test_avoid_key_rejects_llm_content(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = {
        "cards": [
            {"id": f"c{pair}{copy}", "label": label, "pair_id": f"p{pair}"}
            for pair, label in enumerate(("apple", "banana", "cup"))
            for copy in range(2)
        ]
    }

    async def fake_generate_json(system_prompt, user_prompt, response_model):
        return payload

    monkeypatch.setattr(llm_service, "generate_json", fake_generate_json)
    first = generate("memory-match", "easy")
    game_generation._RECENT_LLM_SIGNATURES.clear()
    second = generate("memory-match", "easy", avoid=[first.content_key])

    assert first.source == "llm"
    assert second.source == "fallback"
    assert second.content_key != first.content_key


def test_retry_is_limited_to_transient_statuses(
    openai_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(openai_settings, "llm_max_retries", 1)

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(429, json={"error": "slow down"})

    requests = patch_client(monkeypatch, handler)
    assert asyncio.run(llm_service.generate_json("system", "rate-limit", game_generation.MemoryMatchContent)) is None
    assert len(requests) == 2

    clear_request_cache()

    def bad_request(request: httpx.Request) -> httpx.Response:
        return httpx.Response(400, json={"error": "bad request"})

    bad_requests = patch_client(monkeypatch, bad_request)
    assert asyncio.run(llm_service.generate_json("system", "bad-request", game_generation.MemoryMatchContent)) is None
    assert len(bad_requests) == 1


def test_timeout_is_retried_once(openai_settings, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(openai_settings, "llm_max_retries", 3)

    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.TimeoutException("timed out")

    requests = patch_client(monkeypatch, handler)
    assert asyncio.run(llm_service.generate_json("system", "timeout-case", game_generation.MemoryMatchContent)) is None
    assert len(requests) == 2


def test_identical_recent_requests_are_deduplicated(
    openai_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    payload = {
        "cards": [
            {"id": f"c{pair}{copy}", "label": label, "pair_id": f"p{pair}"}
            for pair, label in enumerate(("apple", "banana", "cup"))
            for copy in range(2)
        ]
    }

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200, json={"choices": [{"message": {"content": json.dumps(payload)}}]}
        )

    requests = patch_client(monkeypatch, handler)
    first = asyncio.run(llm_service.generate_json("system", "dedupe-case", game_generation.MemoryMatchContent))
    second = asyncio.run(llm_service.generate_json("system", "dedupe-case", game_generation.MemoryMatchContent))

    assert first == second
    assert len(requests) == 1


def test_profile_language_is_used_server_side_without_personal_data(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    register(
        client,
        full_name="Eleanor Hayes",
        email="eleanor@example.com",
        preferred_language="Spanish",
        date_of_birth="1950-01-01",
        caregiver_email="care@example.com",
    )
    client.patch(
        "/api/profile",
        json={
            "phone": "555-123-4567",
            "address": "12 Maple Street",
            "condition": "memory condition",
            "care_plan": "daily reminders",
            "emergency_contact_name": "Daniel Hayes",
        },
    )

    seen: dict[str, str] = {}

    async def fake_generate_json(system_prompt, user_prompt, response_model):
        seen["system"] = system_prompt
        seen["user"] = user_prompt
        return None

    monkeypatch.setattr(llm_service, "generate_json", fake_generate_json)
    response = client.post(
        "/api/games/challenges",
        json={
            "game_type": "memory-match",
            "difficulty": "easy",
            "language": "French",  # intentionally disagrees with the stored profile
        },
    )

    assert response.status_code == 200
    assert response.json()["title"] == "Emparejar tarjetas"
    assert "Language: Spanish" in seen["user"]
    for private_value in (
        "Eleanor",
        "eleanor@example.com",
        "1950-01-01",
        "care@example.com",
        "555-123-4567",
        "Maple Street",
        "memory condition",
        "daily reminders",
        "Daniel Hayes",
    ):
        assert private_value not in seen["system"]
        assert private_value not in seen["user"]


def test_missing_api_key_returns_none_without_network(
    openai_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(openai_settings, "llm_api_key", None)

    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError("network must not be called without a key")

    requests = patch_client(monkeypatch, handler)
    secret = SecretStr("unused")
    assert secret.get_secret_value() == "unused"
    assert asyncio.run(llm_service.generate_json("system", "no-key", game_generation.MemoryMatchContent)) is None
    assert requests == []
