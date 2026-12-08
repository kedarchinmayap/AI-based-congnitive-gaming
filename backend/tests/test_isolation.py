"""Tests that patients can only ever reach their own data."""

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models import GameSession, User, utcnow

from .test_auth import register
from .test_progress import add_completed, user_id_for


def test_history_and_details_are_patient_scoped(make_client) -> None:
    patient_a = make_client()
    patient_b = make_client()
    register(patient_a, email="a@example.com", full_name="Patient A")
    register(patient_b, email="b@example.com", full_name="Patient B")

    started = patient_a.post(
        "/api/sessions",
        json={"game_type": "memory-match", "game_name": "Private Game", "difficulty": "Easy"},
    ).json()
    session_id = started["id"]
    patient_a.patch(
        f"/api/sessions/{session_id}/complete", json={"score": 99, "duration_seconds": 120}
    )

    assert patient_b.get("/api/sessions").json() == []
    assert patient_b.get(f"/api/sessions/{session_id}").status_code == 404
    assert (
        patient_b.patch(
            f"/api/sessions/{session_id}/complete", json={"score": 1, "duration_seconds": 60}
        ).status_code
        == 404
    )


def test_dashboard_is_patient_scoped(make_client, session_factory: sessionmaker[Session]) -> None:
    patient_a = make_client()
    patient_b = make_client()
    register(patient_a, email="a@example.com", full_name="Patient A")
    register(patient_b, email="b@example.com", full_name="Patient B")

    uid_a = user_id_for(session_factory, "a@example.com")
    add_completed(session_factory, uid_a, utcnow().date(), score=88, duration_seconds=600)

    a_summary = patient_a.get("/api/dashboard/summary").json()
    b_summary = patient_b.get("/api/dashboard/summary").json()

    assert a_summary["games_played"] == 1
    assert a_summary["first_name"] == "Patient"
    assert b_summary["games_played"] == 0
    assert b_summary["is_new"] is True
    assert b_summary["recent_activity"] == []


def test_progress_is_patient_scoped(make_client, session_factory: sessionmaker[Session]) -> None:
    patient_a = make_client()
    patient_b = make_client()
    register(patient_a, email="a@example.com", full_name="Patient A")
    register(patient_b, email="b@example.com", full_name="Patient B")

    uid_a = user_id_for(session_factory, "a@example.com")
    add_completed(session_factory, uid_a, utcnow().date(), score=88, duration_seconds=600)

    assert patient_a.get("/api/progress/summary?range=week").json()["sessions"] == 1
    assert patient_b.get("/api/progress/summary?range=week").json()["sessions"] == 0


def test_profile_is_patient_scoped(make_client) -> None:
    patient_a = make_client()
    patient_b = make_client()
    register(patient_a, email="a@example.com", full_name="Patient A")
    register(patient_b, email="b@example.com", full_name="Patient B")

    patient_a.patch("/api/profile", json={"full_name": "Changed A"})

    assert patient_a.get("/api/profile").json()["full_name"] == "Changed A"
    assert patient_b.get("/api/profile").json()["full_name"] == "Patient B"
    assert patient_b.get("/api/auth/me").json()["user"]["email"] == "b@example.com"


def test_logout_only_destroys_current_session(make_client) -> None:
    patient_a = make_client()
    patient_b = make_client()
    register(patient_a, email="a@example.com", full_name="Patient A")
    register(patient_b, email="b@example.com", full_name="Patient B")

    assert patient_a.post("/api/auth/logout").status_code == 200
    assert patient_a.get("/api/auth/me").status_code == 401
    assert patient_b.get("/api/auth/me").status_code == 200


def test_database_rows_still_have_correct_owners(
    make_client, session_factory: sessionmaker[Session]
) -> None:
    patient_a = make_client()
    patient_b = make_client()
    register(patient_a, email="a@example.com", full_name="Patient A")
    register(patient_b, email="b@example.com", full_name="Patient B")

    patient_a.post(
        "/api/sessions",
        json={"game_type": "word-recall", "game_name": "A Game", "difficulty": "Easy"},
    )
    patient_b.post(
        "/api/sessions",
        json={"game_type": "word-recall", "game_name": "B Game", "difficulty": "Easy"},
    )

    with session_factory() as db:
        users = {u.email: u.id for u in db.scalars(select(User))}
        sessions = db.scalars(select(GameSession)).all()
        assert len(sessions) == 2
        assert {s.user_id for s in sessions} == set(users.values())
        assert {s.game_name for s in sessions} == {"A Game", "B Game"}
