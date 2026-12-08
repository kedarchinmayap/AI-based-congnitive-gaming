"""Game session lifecycle endpoints, scoped to the authenticated patient."""

import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import GameSession, GameSessionMetric, User, utcnow
from app.schemas import SessionCompleteRequest, SessionResponse, SessionStartRequest
from app.services.game_scoring import calculate_score

router = APIRouter(prefix="/sessions", tags=["sessions"])


def _owned_session(db: Session, session_id: int, user_id: int) -> GameSession:
    session = db.scalar(
        select(GameSession).where(
            GameSession.id == session_id,
            GameSession.user_id == user_id,
        )
    )
    if session is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Game session not found",
        )
    return session


@router.post("", response_model=SessionResponse, status_code=status.HTTP_201_CREATED)
def start_session(
    payload: SessionStartRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> GameSession:
    """Open a session before a game is played."""
    session = GameSession(
        user_id=current_user.id,
        game_type=payload.game_type.strip(),
        game_name=payload.game_name.strip(),
        difficulty=payload.difficulty.strip(),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.patch("/{session_id}/complete", response_model=SessionResponse)
def complete_session(
    session_id: int,
    payload: SessionCompleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> GameSession:
    """Store the result of a session owned by the current patient.

    Legacy ``score``-only calls are unchanged. When ``metrics`` are supplied,
    the backend computes the authoritative score and stores the metric row.
    """
    session = _owned_session(db, session_id, current_user.id)

    if payload.metrics is not None:
        metrics = payload.metrics
        score = calculate_score(session.game_type, payload.duration_seconds, metrics)

        metric = session.metric or GameSessionMetric(session_id=session.id)
        metric.attempts = metrics.attempts
        metric.correct = metrics.correct
        metric.incorrect = metrics.incorrect
        metric.hint_used = metrics.hint_used
        metric.completed = metrics.completed
        metric.content_key = payload.content_key
        metric.details = json.dumps(metrics.model_dump(), sort_keys=True)
        session.metric = metric
    else:
        # The request model guarantees one of score/metrics is present.
        assert payload.score is not None
        score = payload.score

    session.score = score
    session.duration_seconds = payload.duration_seconds
    session.completed = True
    session.completed_at = utcnow()
    db.commit()
    db.refresh(session)
    return session


@router.get("", response_model=list[SessionResponse])
def list_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[GameSession]:
    """Return this patient's game history, most recent first."""
    return list(
        db.scalars(
            select(GameSession)
            .where(GameSession.user_id == current_user.id)
            .order_by(GameSession.started_at.desc())
        )
    )


@router.get("/{session_id}", response_model=SessionResponse)
def get_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> GameSession:
    """Return one session; other patients' sessions are never visible."""
    return _owned_session(db, session_id, current_user.id)
