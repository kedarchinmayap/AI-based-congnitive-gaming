"""Endpoint tests for authenticated game challenges and recommendations."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.models import GameSession, GameSessionMetric, utcnow

from .test_auth import register
from .test_progress import user_id_for

GAME_TYPES = (
    "memory-match",
    "attention-sort",
    "pattern-puzzle",
    "word-recall",
    "number-trail",
    "story-order",
)


@pytest.fixture(autouse=True)
def provider_none(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "llm_provider", "none")
    monkeypatch.setattr(settings, "llm_api_key", None)


def add_session_with_metrics(
    factory: sessionmaker[Session],
    user_id: int,
    *,
    correct: int,
    incorrect: int,
    duration_seconds: int = 300,
    days_ago: int = 0,
    game_type: str = "memory-match",
    completed: bool = True,
) -> None:
    """Insert a session with metric row using only real completed-session data."""
    moment = utcnow() - timedelta(days=days_ago)
    with factory() as db:
        session = GameSession(
            user_id=user_id,
            game_type=game_type,
            game_name=game_type.replace("-", " ").title(),
            difficulty="Medium",
            score=900,
            duration_seconds=duration_seconds,
            completed=completed,
            started_at=moment,
            completed_at=moment if completed else None,
        )
        db.add(session)
        db.flush()
        db.add(
            GameSessionMetric(
                session_id=session.id,
                attempts=correct + incorrect,
                correct=correct,
                incorrect=incorrect,
                hint_used=False,
                completed=completed,
                details='{"source": "test"}',
            )
        )
        db.commit()


def test_game_endpoints_require_authentication(client: TestClient) -> None:
    assert (
        client.post(
            "/api/games/challenges",
            json={"game_type": "memory-match", "difficulty": "easy"},
        ).status_code
        == 401
    )
    assert client.get("/api/games/recommendations").status_code == 401


def test_challenge_endpoint_returns_exact_contract(client: TestClient) -> None:
    register(client)

    response = client.post(
        "/api/games/challenges",
        json={
            "game_type": "word-recall",
            "difficulty": "easy",
            "language": "English",
            "avoid": [],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "game_type",
        "difficulty",
        "title",
        "instructions",
        "content",
        "source",
        "content_key",
    }
    assert body["game_type"] == "word-recall"
    assert body["difficulty"] == "easy"
    assert body["title"] == "Word Recall"
    assert body["source"] == "fallback"
    assert set(body["content"]) == {"prompt", "options", "answer", "explanation"}
    assert body["content"]["answer"] in body["content"]["options"]


def test_challenge_endpoint_validates_request(client: TestClient) -> None:
    register(client)

    assert (
        client.post(
            "/api/games/challenges",
            json={"game_type": "unknown-game", "difficulty": "easy"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/games/challenges",
            json={"game_type": "memory-match", "difficulty": "impossible"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/games/challenges",
            json={"game_type": "memory-match", "difficulty": "easy", "avoid": ["k"] * 21},
        ).status_code
        == 422
    )


def test_challenge_endpoint_uses_no_profile_fields(make_client) -> None:
    patient_a = make_client()
    patient_b = make_client()
    register(patient_a, email="a@example.com", full_name="Secret Patient A")
    register(patient_b, email="b@example.com", full_name="Secret Patient B")

    payload = {"game_type": "pattern-puzzle", "difficulty": "medium", "language": "English"}
    first = patient_a.post("/api/games/challenges", json=payload)
    second = patient_b.post("/api/games/challenges", json=payload)

    assert first.status_code == second.status_code == 200
    assert first.json()["content_key"] == second.json()["content_key"]
    serialised = first.text + second.text
    assert "Secret Patient" not in serialised
    assert "a@example.com" not in serialised
    assert "b@example.com" not in serialised


def test_recommendations_default_to_medium_for_new_patient(client: TestClient) -> None:
    register(client)

    response = client.get("/api/games/recommendations")
    assert response.status_code == 200
    assert response.json() == {game_type: "medium" for game_type in GAME_TYPES}


def test_recommendations_step_harder_using_last_five_completed_sessions(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    uid = user_id_for(session_factory, "eleanor@example.com")

    # Weaker sessions outside the last five must not drag down the average.
    add_session_with_metrics(session_factory, uid, correct=1, incorrect=9, days_ago=6)
    add_session_with_metrics(session_factory, uid, correct=1, incorrect=9, days_ago=5)
    for days_ago in (4, 3, 2, 1, 0):
        add_session_with_metrics(
            session_factory, uid, correct=9, incorrect=1, duration_seconds=300, days_ago=days_ago
        )

    body = client.get("/api/games/recommendations").json()
    assert body["memory-match"] == "hard"
    assert all(value in {"easy", "medium", "hard"} for value in body.values())


def test_recommendations_step_easier_for_low_accuracy(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    uid = user_id_for(session_factory, "eleanor@example.com")

    for days_ago in (2, 1, 0):
        add_session_with_metrics(
            session_factory, uid, correct=2, incorrect=8, duration_seconds=600, days_ago=days_ago
        )

    assert client.get("/api/games/recommendations").json()["memory-match"] == "easy"


def test_recommendations_ignore_unfinished_sessions(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    uid = user_id_for(session_factory, "eleanor@example.com")

    add_session_with_metrics(
        session_factory, uid, correct=10, incorrect=0, duration_seconds=60, completed=False
    )

    assert client.get("/api/games/recommendations").json()["memory-match"] == "medium"


def test_recommendations_are_patient_isolated(
    make_client, session_factory: sessionmaker[Session]
) -> None:
    patient_a = make_client()
    patient_b = make_client()
    register(patient_a, email="a@example.com", full_name="Patient A")
    register(patient_b, email="b@example.com", full_name="Patient B")
    uid_a = user_id_for(session_factory, "a@example.com")

    for days_ago in (2, 1, 0):
        add_session_with_metrics(session_factory, uid_a, correct=10, incorrect=0, days_ago=days_ago)

    assert patient_a.get("/api/games/recommendations").json()["memory-match"] == "hard"
    assert patient_b.get("/api/games/recommendations").json()["memory-match"] == "medium"


def test_recommendations_use_legacy_scores_when_metrics_are_absent(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    uid = user_id_for(session_factory, "eleanor@example.com")
    moment = utcnow()
    with session_factory() as db:
        db.add(
            GameSession(
                user_id=uid,
                game_type="memory-match",
                game_name="Memory Match",
                difficulty="Medium",
                score=950,
                duration_seconds=300,
                completed=True,
                started_at=moment,
                completed_at=moment,
            )
        )
        db.commit()

    assert client.get("/api/games/recommendations").json()["memory-match"] == "hard"
    with session_factory() as db:
        assert db.scalar(select(GameSessionMetric)) is None
