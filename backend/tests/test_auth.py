"""Tests for registration, login, logout and session validation."""

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuthSession, User, utcnow
from app.security import verify_password

VALID_REGISTER = {
    "full_name": "Eleanor Hayes",
    "email": "eleanor@example.com",
    "password": "a-strong-passphrase",
}


def register(client: TestClient, **overrides):
    return client.post("/api/auth/register", json={**VALID_REGISTER, **overrides})


def test_register_creates_user_profile_and_session_cookie(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    response = register(client)

    assert response.status_code == 201
    body = response.json()
    assert body["user"]["email"] == VALID_REGISTER["email"]
    assert body["profile"]["full_name"] == VALID_REGISTER["full_name"]
    assert body["profile"]["preferred_language"] == "English"
    assert "password" not in str(body)
    assert "password_hash" not in str(body)

    set_cookie = response.headers.get("set-cookie", "").lower()
    assert "httponly" in set_cookie
    assert "mindful_session" in set_cookie

    with session_factory() as db:
        user = db.scalar(select(User).where(User.email == VALID_REGISTER["email"]))
        assert user is not None
        assert user.profile is not None
        assert len(user.auth_sessions) == 1


def test_password_is_bcrypt_hashed_not_plaintext(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)

    with session_factory() as db:
        user = db.scalar(select(User).where(func.lower(User.email) == VALID_REGISTER["email"]))
        assert user is not None
        assert user.password_hash != VALID_REGISTER["password"]
        assert user.password_hash.startswith("$2")
        assert verify_password(VALID_REGISTER["password"], user.password_hash)
        assert not verify_password("wrong-password", user.password_hash)


def test_duplicate_registration_is_rejected_case_insensitively(client: TestClient) -> None:
    assert register(client).status_code == 201

    duplicate = register(client, email="ELEANOR@EXAMPLE.COM", full_name="Someone Else")
    assert duplicate.status_code == 409
    assert "already exists" in duplicate.json()["detail"]


def test_login_returns_the_correct_profile(make_client) -> None:
    register_client = make_client()
    assert register(register_client).status_code == 201

    login_client = make_client()
    response = login_client.post(
        "/api/auth/login",
        json={"email": VALID_REGISTER["email"], "password": VALID_REGISTER["password"]},
    )

    assert response.status_code == 200
    assert response.json()["profile"]["full_name"] == VALID_REGISTER["full_name"]
    assert "password" not in str(response.json())


def test_login_rejects_wrong_password(make_client) -> None:
    register(make_client())

    response = make_client().post(
        "/api/auth/login",
        json={"email": VALID_REGISTER["email"], "password": "not-the-password"},
    )
    assert response.status_code == 401
    assert "Incorrect" in response.json()["detail"]


def test_login_rejects_unknown_email(client: TestClient) -> None:
    response = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "some-password"},
    )
    assert response.status_code == 401


def test_registration_validates_input(client: TestClient) -> None:
    assert register(client, email="not-an-email").status_code == 422
    assert register(client, password="short").status_code == 422
    assert register(client, full_name="").status_code == 422


def test_me_requires_authentication(client: TestClient) -> None:
    response = client.get("/api/auth/me")
    assert response.status_code == 401


def test_me_returns_authenticated_patient(client: TestClient) -> None:
    register(client)

    response = client.get("/api/auth/me")
    assert response.status_code == 200
    assert response.json()["user"]["email"] == VALID_REGISTER["email"]
    assert response.json()["profile"]["full_name"] == VALID_REGISTER["full_name"]


def test_logout_invalidates_the_session(client: TestClient) -> None:
    register(client)
    assert client.get("/api/auth/me").status_code == 200

    response = client.post("/api/auth/logout")
    assert response.status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_forged_session_cookie_is_rejected(make_client) -> None:
    forged = make_client()
    forged.cookies.set("mindful_session", "forged-token-value")

    assert forged.get("/api/auth/me").status_code == 401


def test_expired_session_is_rejected(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    from datetime import timedelta

    register(client)
    with session_factory() as db:
        session = db.scalar(select(AuthSession))
        assert session is not None
        session.expires_at = utcnow() - timedelta(minutes=1)
        db.commit()

    assert client.get("/api/auth/me").status_code == 401
