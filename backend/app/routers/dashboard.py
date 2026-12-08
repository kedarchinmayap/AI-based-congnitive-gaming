"""Dashboard summary endpoint for the authenticated patient."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_profile, get_current_user
from app.models import PatientProfile, User
from app.schemas import DashboardResponse
from app.services.progress import build_dashboard

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=DashboardResponse)
def dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    profile: PatientProfile = Depends(get_current_profile),
) -> DashboardResponse:
    """Return statistics derived only from this patient's completed sessions."""
    return build_dashboard(db, current_user.id, profile.full_name, profile.care_plan)
