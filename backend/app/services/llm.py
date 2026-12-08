"""Optional OpenAI-compatible JSON client for game content generation.

This module is deliberately fail-open: any missing configuration or transient
provider problem returns ``None`` so callers can use the local deterministic
fallback. Prompts, responses and API keys are never logged.

Retries are restricted to transient failures (timeouts, transport errors, HTTP
429 and HTTP 5xx) and capped at one retry. A short in-process dedupe cache
prevents repeated identical requests when a challenge is re-requested quickly.
"""

from __future__ import annotations

import hashlib
import json
import logging
import time
from copy import deepcopy
from dataclasses import dataclass
from typing import Any

import httpx
from pydantic import BaseModel

from app.config import get_settings

logger = logging.getLogger(__name__)

_CACHE_TTL_SECONDS = 15.0
_CACHE_MAX_ENTRIES = 64
_cache: dict[str, "_CacheEntry"] = {}


@dataclass(frozen=True)
class _CacheEntry:
    expires_at: float
    result: dict[str, Any] | None


def clear_request_cache() -> None:
    """Clear the short-lived dedupe cache (used by tests and configuration changes)."""
    _cache.clear()


def _cache_key(
    provider: str,
    base_url: str,
    model: str,
    response_model: type[BaseModel],
    system_prompt: str,
    user_prompt: str,
    secret: str,
) -> str:
    key_material = "\x1f".join(
        [
            provider,
            base_url,
            model,
            response_model.__name__,
            system_prompt,
            user_prompt,
            hashlib.sha256(secret.encode("utf-8")).hexdigest()[:16],
        ]
    )
    return hashlib.sha256(key_material.encode("utf-8")).hexdigest()


def _cache_get(key: str) -> tuple[bool, dict[str, Any] | None]:
    entry = _cache.get(key)
    if entry is None:
        return False, None
    if entry.expires_at < time.monotonic():
        _cache.pop(key, None)
        return False, None
    return True, deepcopy(entry.result)


def _cache_put(key: str, result: dict[str, Any] | None) -> None:
    if len(_cache) >= _CACHE_MAX_ENTRIES:
        oldest = min(_cache, key=lambda item: _cache[item].expires_at)
        _cache.pop(oldest, None)
    _cache[key] = _CacheEntry(time.monotonic() + _CACHE_TTL_SECONDS, deepcopy(result))


def _is_retryable(exc: Exception) -> bool:
    if isinstance(exc, httpx.TimeoutException):
        return True
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        return status == 429 or 500 <= status < 600
    return isinstance(exc, httpx.TransportError)


async def generate_json(
    system_prompt: str,
    user_prompt: str,
    response_model: type[BaseModel],
) -> dict[str, Any] | None:
    """Request one JSON object and validate it against ``response_model``.

    Returns ``None`` when the provider is disabled/unconfigured or when any
    part of the request fails. Only transient failures are retried, at most
    once. Identical recent requests reuse a cached result instead of calling
    the provider again.
    """
    settings = get_settings()
    provider = str(getattr(settings, "llm_provider", "none") or "none").strip().lower()

    # No key is needed for "none"; never create an HTTP client in that case.
    if provider == "none" or provider not in {"openai"}:
        return None

    api_key = getattr(settings, "llm_api_key", None)
    secret = api_key.get_secret_value() if api_key is not None else ""
    if not secret:
        return None

    base_url = str(getattr(settings, "llm_base_url", "https://api.openai.com/v1")).rstrip("/")
    model = str(getattr(settings, "llm_model", "gpt-4o-mini"))
    timeout = float(getattr(settings, "llm_timeout_seconds", 10.0))
    temperature = getattr(settings, "llm_temperature", 0)
    configured_retries = int(getattr(settings, "llm_max_retries", 1) or 0)
    attempts = 1 + max(0, min(configured_retries, 1))

    cache_key = _cache_key(
        provider, base_url, model, response_model, system_prompt, user_prompt, secret
    )
    cached, cached_result = _cache_get(cache_key)
    if cached:
        logger.debug("llm request provider=%s cache=hit", provider)
        return cached_result

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "response_format": {"type": "json_object"},
        "temperature": temperature if temperature is not None else 0,
        "store": False,
    }
    headers = {"Authorization": f"Bearer {secret}"}

    for attempt in range(attempts):
        started = time.monotonic()
        status: str | int = "error"
        result: dict[str, Any] | None = None
        retryable = False
        outcome = "failed"
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(
                    f"{base_url}/chat/completions",
                    headers=headers,
                    json=payload,
                )
                status = response.status_code
                response.raise_for_status()
                body = response.json()

            content = body["choices"][0]["message"]["content"]
            raw_json = json.loads(content) if isinstance(content, str) else content
            validated = response_model.model_validate(raw_json)
            result = validated.model_dump()
            outcome = "valid"
        except httpx.HTTPStatusError as exc:
            status = exc.response.status_code
            retryable = _is_retryable(exc)
            outcome = "rate_limited" if status == 429 else "http_error"
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            retryable = _is_retryable(exc)
            outcome = "timeout" if isinstance(exc, httpx.TimeoutException) else "transport_error"
        except Exception as exc:  # never leak provider failures to API callers
            outcome = type(exc).__name__

        logger.debug(
            "llm attempt provider=%s status=%s duration_ms=%d result=%s",
            provider,
            status,
            round((time.monotonic() - started) * 1000),
            outcome,
        )

        if result is not None:
            _cache_put(cache_key, result)
            return result
        if not retryable or attempt + 1 >= attempts:
            _cache_put(cache_key, None)
            return None

    _cache_put(cache_key, None)
    return None
