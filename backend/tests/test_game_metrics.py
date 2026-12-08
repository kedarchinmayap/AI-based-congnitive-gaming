"""Tests for metric-aware session completion and authoritative scoring."""

import json

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models import GameSessionMetric
from app.schemas import GameMetrics
from app.services.game_scoring import calculate_score

from .test_auth import register

METRICS = {
    "attempts": 10,
    "correct": 8,
    "incorrect": 2,
    "completed": True,
    "hint_used": False,
}


def start(client: TestClient) -> int:
    response = client.post(
        "/api/sessions",
        json={
            "game_type": "memory-match",
            "game_name": "Memory Match",
            "difficulty": "Easy",
        },
    )
    assert response.status_code == 201
    return response.json()["id"]


def test_complete_with_metrics_computes_score_and_persists_metric_row(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    session_id = start(client)

    response = client.patch(
        f"/api/sessions/{session_id}/complete",
        json={
            "score": 999,  # supplied but must be overridden by backend scoring
            "duration_seconds": 145,
            "metrics": METRICS,
            "content_key": "challenge-key-123",
        },
    )
    assert response.status_code == 200
    body = response.json()
    # 0.8 accuracy -> 640, completed -> 200, within target -> 50 = 890.
    assert body["score"] == 890
    assert body["duration_seconds"] == 145
    assert body["completed"] is True

    with session_factory() as db:
        metric = db.scalar(select(GameSessionMetric))
        assert metric is not None
        assert metric.session_id == session_id
        assert metric.attempts == 10
        assert metric.correct == 8
        assert metric.incorrect == 2
        assert metric.hint_used is False
        assert metric.completed is True
        assert metric.content_key == "challenge-key-123"
        assert json.loads(metric.details or "{}")["correct"] == 8


def test_legacy_score_only_completion_still_works_without_metric_row(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    session_id = start(client)

    response = client.patch(
        f"/api/sessions/{session_id}/complete",
        json={"score": 77, "duration_seconds": 90},
    )
    assert response.status_code == 200
    assert response.json()["score"] == 77

    with session_factory() as db:
        assert db.scalar(select(GameSessionMetric)) is None


def test_complete_rejects_request_with_neither_score_nor_metrics(client: TestClient) -> None:
    register(client)
    session_id = start(client)

    response = client.patch(
        f"/api/sessions/{session_id}/complete", json={"duration_seconds": 90}
    )
    assert response.status_code == 422


def test_complete_validates_metric_values(client: TestClient) -> None:
    register(client)
    session_id = start(client)
    url = f"/api/sessions/{session_id}/complete"

    assert (
        client.patch(
            url,
            json={"duration_seconds": 90, "metrics": {**METRICS, "correct": -1}},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            url,
            json={"duration_seconds": 90, "metrics": {**METRICS, "completed": 1}},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            url,
            json={
                "duration_seconds": 90,
                "metrics": {**METRICS, "attempts": 4, "correct": 8},
            },
        ).status_code
        == 422
    )
    assert (
        client.patch(
            url,
            json={"duration_seconds": 90, "metrics": {**METRICS, "unknown_field": True}},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            url,
            json={"duration_seconds": 90, "metrics": METRICS, "content_key": ""},
        ).status_code
        == 422
    )


def test_metric_completion_preserves_ownership_checks(
    make_client, session_factory: sessionmaker[Session]
) -> None:
    patient_a = make_client()
    patient_b = make_client()
    register(patient_a, email="a@example.com", full_name="Patient A")
    register(patient_b, email="b@example.com", full_name="Patient B")
    session_id = start(patient_a)

    response = patient_b.patch(
        f"/api/sessions/{session_id}/complete",
        json={"duration_seconds": 120, "metrics": METRICS},
    )
    assert response.status_code == 404

    with session_factory() as db:
        assert db.scalar(select(GameSessionMetric)) is None


def test_calculate_score_is_bounded_and_gentle_about_time() -> None:
    perfect = GameMetrics(attempts=10, correct=10, incorrect=0, completed=True, hint_used=False)
    assert calculate_score("word-recall", 60, perfect) == 1000  # clamped from 1050

    incomplete = GameMetrics(attempts=4, correct=0, incorrect=4, completed=False, hint_used=True)
    # A very slow, unfinished attempt also loses the small time bonus.
    assert calculate_score("memory-match", 2000, incomplete) == 0

    good = GameMetrics(attempts=10, correct=8, incorrect=2, completed=True, hint_used=False)
    brisk = calculate_score("memory-match", 300, good)
    unhurried = calculate_score("memory-match", 540, good)  # 120s over the 420s target
    assert 0 <= unhurried < brisk <= 1000
    assert brisk - unhurried == 4  # one gentle 30-second step
