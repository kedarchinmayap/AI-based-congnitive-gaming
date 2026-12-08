"""Tests for game session creation, completion and retrieval."""

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models import GameSession

from .test_auth import register

START = {
    "game_type": "memory-match",
    "game_name": "Memory Match",
    "difficulty": "Easy",
}


def start(client: TestClient, **overrides):
    return client.post("/api/sessions", json={**START, **overrides})


def test_start_session_creates_unfinished_record(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)

    response = start(client)
    assert response.status_code == 201
    body = response.json()
    assert body["game_type"] == "memory-match"
    assert body["completed"] is False
    assert body["score"] is None
    assert body["duration_seconds"] == 0
    assert body["completed_at"] is None

    with session_factory() as db:
        session = db.scalar(select(GameSession))
        assert session is not None
        assert session.completed is False
        assert session.score is None


def test_complete_session_stores_result(client: TestClient) -> None:
    register(client)
    session_id = start(client).json()["id"]

    response = client.patch(
        f"/api/sessions/{session_id}/complete",
        json={"score": 85, "duration_seconds": 300},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["completed"] is True
    assert body["score"] == 85
    assert body["duration_seconds"] == 300
    assert body["completed_at"] is not None


def test_history_and_detail_return_patient_sessions(client: TestClient) -> None:
    register(client)
    first = start(client, game_name="First Game").json()["id"]
    second = start(client, game_name="Second Game").json()["id"]
    client.patch(f"/api/sessions/{first}/complete", json={"score": 10, "duration_seconds": 60})
    client.patch(f"/api/sessions/{second}/complete", json={"score": 20, "duration_seconds": 120})

    history = client.get("/api/sessions")
    assert history.status_code == 200
    assert len(history.json()) == 2
    assert {item["id"] for item in history.json()} == {first, second}

    detail = client.get(f"/api/sessions/{first}")
    assert detail.status_code == 200
    assert detail.json()["game_name"] == "First Game"
    assert detail.json()["score"] == 10


def test_unfinished_sessions_are_not_counted_as_completed(client: TestClient) -> None:
    register(client)
    session_id = start(client).json()["id"]

    assert client.get("/api/sessions").json()[0]["completed"] is False

    summary = client.get("/api/dashboard/summary").json()
    assert summary["games_played"] == 0
    assert summary["is_new"] is True

    assert client.patch(
        f"/api/sessions/{session_id}/complete",
        json={"score": 5, "duration_seconds": 60},
    ).status_code == 200
    assert client.get("/api/dashboard/summary").json()["games_played"] == 1


def test_missing_session_returns_404(client: TestClient) -> None:
    register(client)
    assert client.get("/api/sessions/999999").status_code == 404
    assert (
        client.patch(
            "/api/sessions/999999/complete", json={"score": 1, "duration_seconds": 60}
        ).status_code
        == 404
    )


def test_session_input_validation(client: TestClient) -> None:
    register(client)

    assert start(client, game_type="").status_code == 422
    assert client.patch(
        "/api/sessions/1/complete", json={"score": -1, "duration_seconds": 60}
    ).status_code == 422
    assert client.patch(
        "/api/sessions/1/complete", json={"score": 10, "duration_seconds": 0}
    ).status_code == 422


def test_sessions_require_authentication(client: TestClient) -> None:
    assert start(client).status_code == 401
    assert client.get("/api/sessions").status_code == 401
