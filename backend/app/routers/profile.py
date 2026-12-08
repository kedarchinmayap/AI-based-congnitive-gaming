"""Patient profile retrieval and editing endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_profile
from app.models import PatientProfile
from app.routers.auth import profile_response
from app.schemas import ProfileResponse, ProfileUpdateRequest

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("", response_model=ProfileResponse)
def get_profile(
    profile: PatientProfile = Depends(get_current_profile),
) -> ProfileResponse:
    """Return the profile belonging to the authenticated patient."""
    return profile_response(profile)


@router.patch("", response_model=ProfileResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    db: Session = Depends(get_db),
    profile: PatientProfile = Depends(get_current_profile),
) -> ProfileResponse:
    """Persist only the supplied profile fields."""
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(profile, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    db.refresh(profile)
    return profile_response(profile)
