"""FastAPI dependencies for authenticated patient requests."""

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import AuthSession, PatientProfile, User, utcnow
from app.security import hash_token

NOT_AUTHENTICATED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Not authenticated or session expired",
    headers={"WWW-Authenticate": "Bearer"},
)


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> User:
    """Resolve the current patient from the signed-in session cookie."""
    token = request.cookies.get(get_settings().session_cookie_name)
    if not token:
        raise NOT_AUTHENTICATED

    session = db.scalar(
        select(AuthSession).where(
            AuthSession.token_hash == hash_token(token),
            AuthSession.expires_at > utcnow(),
        )
    )
    if session is None:
        raise NOT_AUTHENTICATED

    user = db.get(User, session.user_id)
    if user is None:
        raise NOT_AUTHENTICATED
    return user


def get_current_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PatientProfile:
    """Return the profile belonging to the authenticated user."""
    profile = db.scalar(
        select(PatientProfile).where(PatientProfile.user_id == current_user.id)
    )
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile not found",
        )
    return profile
