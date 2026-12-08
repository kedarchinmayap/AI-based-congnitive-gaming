"""Central application configuration loaded from environment variables."""

from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings, overridable via environment variables or a .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Dementia AI Cognitive Gaming API"
    app_version: str = "0.1.0"
    api_prefix: str = "/api"
    # "development" keeps the permissive local defaults. Set to "production"
    # to enforce secure settings at startup (see validate_production_settings).
    environment: str = "development"
    database_url: str = "sqlite:///./dementia.db"
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # Authentication. Override all of these in production via environment variables.
    secret_key: str = "dev-only-secret-change-me"
    session_cookie_name: str = "mindful_session"
    session_ttl_hours: int = 168
    cookie_secure: bool = False
    cookie_samesite: str = "lax"

    daily_goal_minutes: int = 20

    # Optional LLM provider for game content. "none" (the default) keeps every
    # request local and deterministic. Secrets are held as SecretStr and are
    # never logged or returned by the API.
    llm_provider: str = "none"
    llm_api_key: SecretStr | None = None
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"
    llm_timeout_seconds: float = 10.0
    llm_max_retries: int = 1
    # Kept explicit so the value read by llm.py is configurable rather than a
    # silent getattr default that an operator cannot set.
    llm_temperature: float = 0.0

    def validate_production_settings(self) -> None:
        """Fail fast on insecure defaults when ``ENVIRONMENT=production``.

        Development and the automated test suite keep the permissive defaults,
        so this guard is deliberately opt-in and cannot weaken existing flows.
        """
        if self.environment.strip().lower() != "production":
            return
        problems: list[str] = []
        if self.secret_key.strip() in {"", "dev-only-secret-change-me", "replace-with-a-long-random-value"}:
            problems.append("SECRET_KEY must be replaced with a long random value")
        if not self.cookie_secure:
            problems.append("COOKIE_SECURE must be true over HTTPS")
        if "*" in self.cors_origins:
            problems.append("CORS_ORIGINS must not contain '*' while cookies are used")
        if problems:
            raise RuntimeError("Insecure production configuration: " + "; ".join(problems))


@lru_cache
def get_settings() -> Settings:
    """Return a cached settings instance so .env is read only once."""
    return Settings()
