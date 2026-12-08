"""Production configuration guard (opt-in; development defaults stay permissive)."""

import pytest

from app.config import Settings

SECURE = {
    "environment": "production",
    "secret_key": "a-long-random-production-secret",
    "cookie_secure": True,
    "cors_origins": ["https://app.example.edu"],
}


def test_development_defaults_are_allowed():
    """The opt-in guard must not disturb local development or the test suite."""
    Settings().validate_production_settings()


def test_production_rejects_placeholder_secret():
    settings = Settings(**{**SECURE, "secret_key": "dev-only-secret-change-me"})
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        settings.validate_production_settings()


def test_production_rejects_insecure_cookie():
    settings = Settings(**{**SECURE, "cookie_secure": False})
    with pytest.raises(RuntimeError, match="COOKIE_SECURE"):
        settings.validate_production_settings()


def test_production_rejects_wildcard_cors():
    settings = Settings(**{**SECURE, "cors_origins": ["*"]})
    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        settings.validate_production_settings()


def test_production_accepts_secure_settings():
    Settings(**SECURE).validate_production_settings()
