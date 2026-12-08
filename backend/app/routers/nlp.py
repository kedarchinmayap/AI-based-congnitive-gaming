"""Authenticated NLP utility endpoints.

These endpoints expose the provider-independent NLP service for tests and
future clients. They never call an LLM and never receive profile details.
"""

from fastapi import APIRouter, Depends

from app.dependencies import get_current_user
from app.models import User
from app.schemas import (
    NLPAlternativeResponse,
    NLPIdentifyRequest,
    NLPIdentifyResponse,
    NLPValidateRequest,
    NLPValidateResponse,
)
from app.services import nlp
from app.services.language_registry import canonicalize_language

router = APIRouter(prefix="/nlp", tags=["nlp"])


@router.post("/identify", response_model=NLPIdentifyResponse)
def identify_language(
    payload: NLPIdentifyRequest,
    _current_user: User = Depends(get_current_user),
) -> NLPIdentifyResponse:
    """Identify language from Unicode script and marker vocabulary."""
    summary = nlp.language_summary(payload.text, payload.preferred_language)
    return NLPIdentifyResponse(
        normalized=str(summary["normalized"]),
        tokens=list(summary["tokens"]),  # type: ignore[arg-type]
        script=summary["script"],  # type: ignore[arg-type]
        detected_code=summary["detected_code"],  # type: ignore[arg-type]
        detected_label=summary["detected_label"],  # type: ignore[arg-type]
        confidence=float(summary["confidence"]),  # type: ignore[arg-type]
        method=str(summary["method"]),
        alternatives=[
            NLPAlternativeResponse(**item) for item in summary["alternatives"]  # type: ignore[union-attr]
        ],
    )


@router.post("/validate", response_model=NLPValidateResponse)
def validate_language(
    payload: NLPValidateRequest,
    _current_user: User = Depends(get_current_user),
) -> NLPValidateResponse:
    """Validate text against an expected language and optional vocabulary."""
    expected = canonicalize_language(payload.expected_language) or "en"
    result = nlp.validate_language_text(payload.text, expected, vocabulary=tuple(payload.vocabulary))
    return NLPValidateResponse(
        ok=result.ok,
        reasons=list(result.reasons),
        detected_code=result.identification.code,
        confidence=result.identification.confidence,
    )
