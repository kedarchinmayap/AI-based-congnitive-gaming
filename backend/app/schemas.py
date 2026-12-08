"""Pydantic request and response models shared by the API routers."""

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, RootModel, field_validator, model_validator

from app.services.language_registry import is_supported_language


class HealthResponse(BaseModel):
    """Payload returned by the health-check endpoint."""

    status: Literal["ok"]
    service: str
    version: str
    database: Literal["connected"]


class MessageResponse(BaseModel):
    """Generic success message."""

    message: str


# ---------------------------------------------------------------------------
# Authentication and profiles
# ---------------------------------------------------------------------------


class RegisterRequest(BaseModel):
    """Fields collected by the existing registration screen."""

    full_name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    date_of_birth: date | None = None
    caregiver_email: EmailStr | None = None
    preferred_language: str = Field(default="English", min_length=1, max_length=50)

    @field_validator("preferred_language")
    @classmethod
    def validate_preferred_language(cls, value: str) -> str:
        if not is_supported_language(value):
            raise ValueError("preferred_language must be a registered language code or name")
        return value


class LoginRequest(BaseModel):
    """Credentials for the existing sign-in screen."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    """Public user data — never includes the password hash."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    created_at: datetime


class ProfileResponse(BaseModel):
    """Patient profile plus the derived age."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    preferred_language: str
    date_of_birth: date | None
    age: int | None
    caregiver_email: EmailStr | None
    phone: str | None
    address: str | None
    condition: str | None
    care_plan: str | None
    emergency_contact_name: str | None
    emergency_contact_relation: str | None
    emergency_contact_phone: str | None
    created_at: datetime


class AuthResponse(BaseModel):
    """Returned after registration, login and session validation."""

    user: UserResponse
    profile: ProfileResponse


class ProfileUpdateRequest(BaseModel):
    """Only supplied fields are updated."""

    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    preferred_language: str | None = Field(default=None, min_length=1, max_length=50)
    date_of_birth: date | None = None
    caregiver_email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)
    address: str | None = Field(default=None, max_length=200)
    condition: str | None = Field(default=None, max_length=120)
    care_plan: str | None = Field(default=None, max_length=200)
    emergency_contact_name: str | None = Field(default=None, max_length=120)
    emergency_contact_relation: str | None = Field(default=None, max_length=60)
    emergency_contact_phone: str | None = Field(default=None, max_length=40)

    @field_validator("preferred_language")
    @classmethod
    def validate_preferred_language(cls, value: str | None) -> str | None:
        if value is not None and not is_supported_language(value):
            raise ValueError("preferred_language must be a registered language code or name")
        return value


# ---------------------------------------------------------------------------
# Adaptive games (Phase 4)
# ---------------------------------------------------------------------------

DifficultyLiteral = Literal["easy", "medium", "hard"]
GameTypeLiteral = Literal[
    "memory-match",
    "attention-sort",
    "pattern-puzzle",
    "word-recall",
    "number-trail",
    "story-order",
]


class GameMetrics(BaseModel):
    """Authoritative gameplay metrics supplied when a session is completed."""

    model_config = ConfigDict(extra="forbid")

    attempts: int = Field(ge=0, strict=True)
    correct: int = Field(ge=0, strict=True)
    incorrect: int = Field(ge=0, strict=True)
    completed: bool = Field(strict=True)
    hint_used: bool = Field(strict=True)

    @model_validator(mode="after")
    def counts_are_consistent(self) -> "GameMetrics":
        if self.correct + self.incorrect > self.attempts:
            raise ValueError("correct + incorrect cannot exceed attempts")
        return self


class ChallengeRequest(BaseModel):
    """Request for one locally generated or LLM-assisted challenge."""

    model_config = ConfigDict(extra="forbid")

    game_type: GameTypeLiteral
    difficulty: DifficultyLiteral
    language: str = Field(default="English", min_length=1, max_length=50)
    avoid: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("language", "avoid")
    @classmethod
    def clean_text_fields(cls, value: str | list[str]) -> str | list[str]:
        if isinstance(value, str):
            cleaned = value.strip()
            if not cleaned:
                raise ValueError("language must not be blank")
            if not is_supported_language(cleaned):
                raise ValueError("language must be a registered language code or name")
            return cleaned
        for item in value:
            if len(item) > 200:
                raise ValueError("avoid keys must be at most 200 characters")
        return [item.strip() for item in value]


class ChallengeResponse(BaseModel):
    """Game content ready for the client. ``content`` follows the game schema."""

    model_config = ConfigDict(extra="forbid")

    game_type: GameTypeLiteral
    difficulty: DifficultyLiteral
    title: str
    instructions: str
    content: dict[str, Any]
    source: Literal["llm", "fallback"]
    content_key: str = Field(min_length=1, max_length=200)


class RecommendationResponse(RootModel[dict[GameTypeLiteral, DifficultyLiteral]]):
    """Flat map of all six game types to their next lowercase difficulty."""


# ---------------------------------------------------------------------------
# Game sessions
# ---------------------------------------------------------------------------


class SessionStartRequest(BaseModel):
    """Start a session before the game itself is played."""

    game_type: str = Field(min_length=1, max_length=64)
    game_name: str = Field(min_length=1, max_length=120)
    difficulty: str = Field(default="Easy", min_length=1, max_length=32)


class SessionCompleteRequest(BaseModel):
    """Persist the result when a session finishes.

    Legacy callers send only ``score``. New callers send ``metrics`` and may
    omit ``score``; in that case the backend computes the authoritative score.
    """

    score: int | None = Field(default=None, ge=0, le=1_000_000)
    duration_seconds: int = Field(gt=0, le=86_400)
    metrics: GameMetrics | None = None
    content_key: str | None = Field(default=None, min_length=1, max_length=200)

    @model_validator(mode="after")
    def score_or_metrics_required(self) -> "SessionCompleteRequest":
        if self.score is None and self.metrics is None:
            raise ValueError("provide either score or metrics")
        return self


class SessionResponse(BaseModel):
    """Public view of a stored game session."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    game_type: str
    game_name: str
    difficulty: str
    score: int | None
    duration_seconds: int
    completed: bool
    started_at: datetime
    completed_at: datetime | None


# ---------------------------------------------------------------------------
# Dashboard and progress
# ---------------------------------------------------------------------------


class ChartPointResponse(BaseModel):
    """One labelled bar in an activity or score chart."""

    label: str
    value: int


class ActivityResponse(BaseModel):
    """One recent completed game for the activity feed."""

    id: int
    title: str
    detail: str
    when: str
    game_type: str
    score: int
    completed_at: datetime


class DashboardResponse(BaseModel):
    """Everything the existing dashboard needs, for the current patient only."""

    first_name: str
    is_new: bool
    care_plan: str
    games_played: int
    current_streak: int
    best_streak: int
    active_days: int
    total_minutes: int
    daily_goal_minutes: int
    daily_minutes: int
    weekly_minutes: int
    weekly_activity: list[ChartPointResponse]
    recent_activity: list[ActivityResponse]


class SkillResponse(BaseModel):
    """Average score achieved in one game category."""

    name: str
    score: int
    game_type: str


class MilestoneResponse(BaseModel):
    """A milestone derived from real completed sessions."""

    id: str
    title: str
    detail: str
    when: str


class ProgressResponse(BaseModel):
    """Progress data for one selected range."""

    range: str
    average_score: int
    improvement: int
    sessions: int
    consistency: int
    current_streak: int
    best_streak: int
    total_minutes: int
    chart: list[ChartPointResponse]
    skills: list[SkillResponse]
    milestones: list[MilestoneResponse]


# ---------------------------------------------------------------------------
# Phase 6 language registry and NLP
# ---------------------------------------------------------------------------


class LanguageMetadataResponse(BaseModel):
    """One selectable language with native-script display metadata."""

    code: str
    label: str
    native_name: str
    direction: Literal["ltr", "rtl"]
    script: str
    support_level: Literal["curated", "partial"]


class LanguageListResponse(BaseModel):
    """All registered languages plus the safe default."""

    default_code: str
    languages: list[LanguageMetadataResponse]


class NLPIdentifyRequest(BaseModel):
    """Text to analyse; the preferred language is only a weak prior."""

    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=1000)
    preferred_language: str | None = Field(default=None, max_length=50)

    @field_validator("preferred_language")
    @classmethod
    def validate_preferred_language(cls, value: str | None) -> str | None:
        if value is not None and not is_supported_language(value):
            raise ValueError("preferred_language must be a registered language code or name")
        return value


class NLPAlternativeResponse(BaseModel):
    """A secondary language guess from identification."""

    code: str
    confidence: float


class NLPIdentifyResponse(BaseModel):
    """Normalized text, tokens and an evidence-based language guess."""

    normalized: str
    tokens: list[str]
    script: str | None
    detected_code: str | None
    detected_label: str | None
    confidence: float
    method: str
    alternatives: list[NLPAlternativeResponse]


class NLPValidateRequest(BaseModel):
    """Check generated text against an expected language and vocabulary."""

    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=1000)
    expected_language: str = Field(min_length=1, max_length=50)
    vocabulary: list[str] = Field(default_factory=list, max_length=500)

    @field_validator("expected_language")
    @classmethod
    def validate_expected_language(cls, value: str) -> str:
        if not is_supported_language(value):
            raise ValueError("expected_language must be a registered language code or name")
        return value


class NLPValidateResponse(BaseModel):
    """Result of language-aware validation."""

    ok: bool
    reasons: list[str]
    detected_code: str | None
    confidence: float
