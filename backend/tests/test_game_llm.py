"""LLM client tests using httpx MockTransport — no real network is used."""

import asyncio
import json
import logging

import httpx
import pytest
from pydantic import SecretStr

from app.config import get_settings
from app.services import llm as llm_service
from app.services.game_generation import generate_challenge
from app.services.game_generation import MemoryMatchContent

_REAL_ASYNC_CLIENT = httpx.AsyncClient


def valid_memory_content() -> dict:
    cards = []
    for pair_index, label in enumerate(("apple", "banana", "cup")):
        for copy in range(2):
            cards.append(
                {"id": f"c{pair_index}{copy}", "label": label, "pair_id": f"p{pair_index}"}
            )
    return {"cards": cards}


@pytest.fixture()
def openai_settings(monkeypatch: pytest.MonkeyPatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "llm_provider", "openai")
    monkeypatch.setattr(settings, "llm_api_key", SecretStr("sk-test-key"))
    monkeypatch.setattr(settings, "llm_base_url", "https://llm.example.test/v1/")
    monkeypatch.setattr(settings, "llm_model", "fake-model")
    monkeypatch.setattr(settings, "llm_timeout_seconds", 2.0)
    monkeypatch.setattr(settings, "llm_max_retries", 0)
    return settings


def patch_client(monkeypatch: pytest.MonkeyPatch, handler) -> list[httpx.Request]:
    requests: list[httpx.Request] = []

    def transport_handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return handler(request)

    def factory(**kwargs):
        return _REAL_ASYNC_CLIENT(transport=httpx.MockTransport(transport_handler), **kwargs)

    monkeypatch.setattr(llm_service.httpx, "AsyncClient", factory)
    return requests


def test_generate_json_validates_success_and_never_logs_secrets(
    openai_settings, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    payload = valid_memory_content()

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": json.dumps(payload)}}]},
        )

    requests = patch_client(monkeypatch, handler)
    caplog.set_level(logging.DEBUG, logger="app.services.llm")

    result = asyncio.run(
        llm_service.generate_json(
            "SYSTEM-PROMPT-MARKER", "USER-PROMPT-MARKER", MemoryMatchContent
        )
    )

    assert result["cards"] == payload["cards"]
    assert result["explanation"] == ""
    assert len(requests) == 1
    request = requests[0]
    assert str(request.url) == "https://llm.example.test/v1/chat/completions"
    assert request.headers["authorization"] == "Bearer sk-test-key"

    body = json.loads(request.content)
    assert body["model"] == "fake-model"
    assert body["messages"] == [
        {"role": "system", "content": "SYSTEM-PROMPT-MARKER"},
        {"role": "user", "content": "USER-PROMPT-MARKER"},
    ]
    assert body["response_format"] == {"type": "json_object"}
    assert body["temperature"] == 0
    assert body["store"] is False

    assert "sk-test-key" not in caplog.text
    assert "SYSTEM-PROMPT-MARKER" not in caplog.text
    assert "USER-PROMPT-MARKER" not in caplog.text


def test_generate_json_with_provider_none_makes_no_network_call(
    openai_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(openai_settings, "llm_provider", "none")

    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError("network must not be used when provider is none")

    requests = patch_client(monkeypatch, handler)
    result = asyncio.run(llm_service.generate_json("system", "user", MemoryMatchContent))

    assert result is None
    assert requests == []


def test_generate_json_without_key_makes_no_network_call(
    openai_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(openai_settings, "llm_api_key", None)

    def handler(request: httpx.Request) -> httpx.Response:
        raise AssertionError("network must not be used without a key")

    requests = patch_client(monkeypatch, handler)
    result = asyncio.run(llm_service.generate_json("system", "user", MemoryMatchContent))

    assert result is None
    assert requests == []


def test_generate_json_returns_none_on_invalid_json(
    openai_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="{not-json")

    requests = patch_client(monkeypatch, handler)
    result = asyncio.run(llm_service.generate_json("system", "user", MemoryMatchContent))

    assert result is None
    assert len(requests) == 1  # llm_max_retries was 0


def test_generate_json_returns_none_on_invalid_schema(
    openai_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"choices": [{"message": {"content": '{"cards":[]}'}}]})

    patch_client(monkeypatch, handler)
    result = asyncio.run(llm_service.generate_json("system", "user", MemoryMatchContent))
    assert result is None


def test_generate_json_caps_retries_at_one(
    openai_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(openai_settings, "llm_max_retries", 99)

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"error": "busy"})

    requests = patch_client(monkeypatch, handler)
    result = asyncio.run(llm_service.generate_json("system", "user", MemoryMatchContent))

    assert result is None
    assert len(requests) == 2  # initial attempt plus one retry


def test_generate_challenge_accepts_valid_llm_content(monkeypatch: pytest.MonkeyPatch) -> None:
    payload = valid_memory_content()
    seen: dict[str, str] = {}

    async def fake_generate_json(system_prompt, user_prompt, response_model):
        seen["system"] = system_prompt
        seen["user"] = user_prompt
        assert response_model is MemoryMatchContent
        return payload

    monkeypatch.setattr(llm_service, "generate_json", fake_generate_json)
    challenge = asyncio.run(
        generate_challenge("memory-match", "easy", language="English", avoid=["old-key"])
    )

    assert challenge.source == "llm"
    assert challenge.content["cards"] == payload["cards"]
    assert challenge.content["explanation"]
    assert "Game type: memory-match" in seen["user"]
    assert "Avoid content keys: old-key" in seen["user"]
    assert "Eleanor" not in seen["user"]
    assert "eleanor@example.com" not in seen["user"]


def test_generate_challenge_falls_back_when_llm_content_is_invalid(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fake_generate_json(system_prompt, user_prompt, response_model):
        return {"cards": []}

    monkeypatch.setattr(llm_service, "generate_json", fake_generate_json)
    challenge = asyncio.run(generate_challenge("memory-match", "easy"))

    assert challenge.source == "fallback"
    assert len(challenge.content["cards"]) == 6
