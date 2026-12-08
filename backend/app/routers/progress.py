"""Progress history endpoints for the authenticated patient."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models import User
from app.schemas import ProgressResponse
from app.services.progress import build_progress

router = APIRouter(prefix="/progress", tags=["progress"])


@router.get("/summary", response_model=ProgressResponse)
def progress_summary(
    range: str = Query(default="week", pattern="^(week|month|3 months)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProgressResponse:
    """Return progress calculated from this patient's completed sessions."""
    return build_progress(db, current_user.id, range)
