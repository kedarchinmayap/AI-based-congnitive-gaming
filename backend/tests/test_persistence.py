"""Tests for SQLite persistence and additive schema initialization."""

from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import Session, sessionmaker

from app.database import Base
from app.models import AuthSession, GameSession, PatientProfile, User, utcnow

from .test_auth import register


def test_expected_tables_exist() -> None:
    assert {"users", "patient_profiles", "auth_sessions", "game_sessions"}.issubset(
        Base.metadata.tables.keys()
    )


def test_relationships_and_unique_email_constraints() -> None:
    users = Base.metadata.tables["users"]
    profiles = Base.metadata.tables["patient_profiles"]
    sessions = Base.metadata.tables["game_sessions"]
    auth = Base.metadata.tables["auth_sessions"]

    assert any(column.name == "email" and column.unique for column in users.columns)
    assert any(
        foreign_key.target_fullname == "users.id"
        for column in profiles.columns
        for foreign_key in column.foreign_keys
    )
    assert any(
        foreign_key.target_fullname == "users.id"
        for column in sessions.columns
        for foreign_key in column.foreign_keys
    )
    assert any(
        foreign_key.target_fullname == "users.id"
        for column in auth.columns
        for foreign_key in column.foreign_keys
    )


def test_data_written_via_api_is_visible_in_a_fresh_session(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    session_id = client.post(
        "/api/sessions",
        json={"game_type": "memory-match", "game_name": "Persistent", "difficulty": "Easy"},
    ).json()["id"]
    client.patch(
        f"/api/sessions/{session_id}/complete", json={"score": 77, "duration_seconds": 180}
    )
    client.patch("/api/profile", json={"preferred_language": "German"})

    with session_factory() as db:
        user = db.scalar(select(User))
        assert user is not None
        assert user.profile is not None
        assert user.profile.preferred_language == "German"
        assert len(user.auth_sessions) == 1
        assert len(user.game_sessions) == 1
        session = user.game_sessions[0]
        assert session.completed is True
        assert session.score == 77
        assert session.duration_seconds == 180


def test_data_inserted_directly_is_visible_via_api(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    with session_factory() as db:
        user = db.scalar(select(User))
        assert user is not None
        db.add(
            GameSession(
                user_id=user.id,
                game_type="attention-sort",
                game_name="Directly Inserted",
                difficulty="Moderate",
                score=55,
                duration_seconds=900,
                completed=True,
                started_at=utcnow(),
                completed_at=utcnow(),
            )
        )
        db.commit()

    history = client.get("/api/sessions").json()
    assert len(history) == 1
    assert history[0]["game_name"] == "Directly Inserted"
    assert client.get("/api/dashboard/summary").json()["games_played"] == 1


def test_session_rows_survive_session_factory_reuse(
    session_factory: sessionmaker[Session],
) -> None:
    with session_factory() as db:
        user = User(email="persist@example.com", password_hash="$2fakehash", created_at=utcnow())
        db.add(user)
        db.flush()
        db.add(
            PatientProfile(user_id=user.id, full_name="Persisted Patient", created_at=utcnow())
        )
        db.commit()

    with session_factory() as db:
        user = db.scalar(select(User).where(User.email == "persist@example.com"))
        assert user is not None
        assert user.profile is not None
        assert user.profile.full_name == "Persisted Patient"

    with session_factory() as db:
        count = db.scalar(text("SELECT COUNT(*) FROM users"))
        assert count == 1
