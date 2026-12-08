"""Authenticated challenge generation and gentle difficulty recommendations."""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_profile, get_current_user
from app.models import GameSession, PatientProfile, User
from app.schemas import ChallengeRequest, ChallengeResponse, RecommendationResponse
from app.services.game_generation import generate_challenge
from app.services.game_scoring import TARGET_SECONDS, recommend_difficulty
from app.services.language import canonical_language

router = APIRouter(prefix="/games", tags=["games"])
GAME_TYPES = tuple(TARGET_SECONDS)


@router.post("/challenges", response_model=ChallengeResponse)
async def create_challenge(
    payload: ChallengeRequest,
    current_profile: PatientProfile = Depends(get_current_profile),
) -> ChallengeResponse:
    """Return one challenge for the authenticated patient's request."""
    # Only the stored, non-identifying language preference is used. The client
    # language field remains accepted for backward compatibility, but is not
    # trusted; no names, contact details, diagnoses or care plans reach prompts.
    language = canonical_language(current_profile.preferred_language)
    return await generate_challenge(
        game_type=payload.game_type,
        difficulty=payload.difficulty,
        language=language,
        avoid=payload.avoid,
    )


@router.get("/recommendations", response_model=RecommendationResponse)
def get_recommendations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> RecommendationResponse:
    """Recommend lowercase next difficulties from this patient's real sessions."""
    sessions = db.scalars(
        select(GameSession)
        .where(GameSession.user_id == current_user.id, GameSession.completed.is_(True))
        .order_by(GameSession.completed_at.desc())
    ).all()

    by_type: dict[str, list[GameSession]] = {game_type: [] for game_type in GAME_TYPES}
    for session in sessions:
        if session.game_type in by_type:
            by_type[session.game_type].append(session)

    recommendations = {
        game_type: recommend_difficulty(by_type[game_type]).lower() for game_type in GAME_TYPES
    }
    return RecommendationResponse(recommendations)
