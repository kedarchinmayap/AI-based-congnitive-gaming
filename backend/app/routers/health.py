"""Health-check endpoint used by clients and deployment probes."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import schemas
from app.config import get_settings
from app.database import get_db

router = APIRouter(tags=["health"])


@router.get("/health", response_model=schemas.HealthResponse)
def health_check(db: Session = Depends(get_db)) -> schemas.HealthResponse:
    """Report API status and confirm the database connection is usable."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable",
        ) from exc

    settings = get_settings()
    return schemas.HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        database="connected",
    )
