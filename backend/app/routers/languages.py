"""Public metadata endpoint for the registered UI languages."""

from fastapi import APIRouter

from app.schemas import LanguageListResponse, LanguageMetadataResponse
from app.services.language_registry import (
    DEFAULT_LANGUAGE_CODE,
    language_metadata,
)

router = APIRouter(prefix="/languages", tags=["languages"])


@router.get("", response_model=LanguageListResponse)
def list_languages() -> LanguageListResponse:
    """Return native-script language choices without exposing patient data."""
    return LanguageListResponse(
        default_code=DEFAULT_LANGUAGE_CODE,
        languages=[LanguageMetadataResponse(**item) for item in language_metadata()],
    )
