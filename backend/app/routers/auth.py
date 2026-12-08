"""Registration, login, logout and session validation endpoints."""

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.dependencies import get_current_profile, get_current_user
from app.models import AuthSession, PatientProfile, User, utcnow
from app.schemas import (
    AuthResponse,
    LoginRequest,
    MessageResponse,
    ProfileResponse,
    RegisterRequest,
    UserResponse,
)
from app.security import create_session_token, hash_password, hash_token, verify_password
from app.services.progress import age_on

router = APIRouter(prefix="/auth", tags=["auth"])


def profile_response(profile: PatientProfile) -> ProfileResponse:
    """Build the public profile payload with a derived age."""
    return ProfileResponse(
        id=profile.id,
        full_name=profile.full_name,
        preferred_language=profile.preferred_language,
        date_of_birth=profile.date_of_birth,
        age=age_on(profile.date_of_birth, utcnow().date()),
        caregiver_email=profile.caregiver_email,
        phone=profile.phone,
        address=profile.address,
        condition=profile.condition,
        care_plan=profile.care_plan,
        emergency_contact_name=profile.emergency_contact_name,
        emergency_contact_relation=profile.emergency_contact_relation,
        emergency_contact_phone=profile.emergency_contact_phone,
        created_at=profile.created_at,
    )


def _create_session(db: Session, response: Response, user_id: int) -> None:
    """Create a server-side session and attach its opaque token as an HttpOnly cookie."""
    settings = get_settings()
    # Housekeeping: discard expired session rows before inserting a new one so
    # the table cannot grow without bound. Expiry itself is enforced on read.
    db.execute(delete(AuthSession).where(AuthSession.expires_at <= utcnow()))
    token = create_session_token()
    db.add(
        AuthSession(
            user_id=user_id,
            token_hash=hash_token(token),
            expires_at=utcnow() + timedelta(hours=settings.session_ttl_hours),
        )
    )
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=settings.session_ttl_hours * 3600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    payload: RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthResponse:
    """Create a patient account and an associated profile."""
    email = str(payload.email).lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists",
        )

    user = User(email=email, password_hash=hash_password(payload.password))
    db.add(user)
    db.flush()

    profile = PatientProfile(
        user_id=user.id,
        full_name=payload.full_name.strip(),
        preferred_language=payload.preferred_language.strip(),
        date_of_birth=payload.date_of_birth,
        caregiver_email=str(payload.caregiver_email).lower() if payload.caregiver_email else None,
    )
    db.add(profile)

    _create_session(db, response, user.id)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists",
        ) from exc

    return AuthResponse(
        user=UserResponse.model_validate(user),
        profile=profile_response(profile),
    )


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthResponse:
    """Authenticate with email and password and start a new session."""
    email = str(payload.email).lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))

    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email address or password",
        )

    profile = db.scalar(select(PatientProfile).where(PatientProfile.user_id == user.id))
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile not found",
        )

    _create_session(db, response, user.id)
    db.commit()

    return AuthResponse(
        user=UserResponse.model_validate(user),
        profile=profile_response(profile),
    )


@router.post("/logout", response_model=MessageResponse)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MessageResponse:
    """Invalidate the current session cookie and its stored token hash."""
    settings = get_settings()
    token = request.cookies.get(settings.session_cookie_name)
    if token:
        session = db.scalar(
            select(AuthSession).where(
                AuthSession.token_hash == hash_token(token),
                AuthSession.user_id == current_user.id,
            )
        )
        if session is not None:
            db.delete(session)
            db.commit()
    response.delete_cookie(key=settings.session_cookie_name, path="/")
    return MessageResponse(message="Signed out successfully")


@router.get("/me", response_model=AuthResponse)
def me(
    current_user: User = Depends(get_current_user),
    profile: PatientProfile = Depends(get_current_profile),
) -> AuthResponse:
    """Return the authenticated user and profile, or 401 when the session expired."""
    return AuthResponse(
        user=UserResponse.model_validate(current_user),
        profile=profile_response(profile),
    )
