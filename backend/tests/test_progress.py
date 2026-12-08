"""Tests for dashboard and progress calculations."""

from datetime import date, datetime, time, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.models import GameSession, User, utcnow
from app.services.progress import age_on, calculate_streaks

from .test_auth import register


def add_completed(
    factory: sessionmaker[Session],
    user_id: int,
    completed_at: date,
    *,
    score: int = 70,
    duration_seconds: int = 600,
    game_type: str = "memory-match",
    game_name: str = "Memory Match",
) -> None:
    """Insert a completed session with a chosen calendar date."""
    moment = datetime.combine(completed_at, time.min)
    with factory() as db:
        db.add(
            GameSession(
                user_id=user_id,
                game_type=game_type,
                game_name=game_name,
                difficulty="Easy",
                score=score,
                duration_seconds=duration_seconds,
                completed=True,
                started_at=moment,
                completed_at=moment,
            )
        )
        db.commit()


def user_id_for(factory: sessionmaker[Session], email: str) -> int:
    from sqlalchemy import select

    with factory() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        return user.id


def test_calculate_streaks_handles_consecutive_days_and_gaps() -> None:
    today = date(2026, 11, 17)
    assert calculate_streaks(set(), today) == (0, 0)
    assert calculate_streaks({today, today - timedelta(days=1), today - timedelta(days=2)}, today) == (3, 3)

    gap = {today, today - timedelta(days=2), today - timedelta(days=3)}
    assert calculate_streaks(gap, today) == (1, 2)

    yesterday_run = {today - timedelta(days=1), today - timedelta(days=2)}
    assert calculate_streaks(yesterday_run, today) == (2, 2)

    old_only = {today - timedelta(days=2)}
    assert calculate_streaks(old_only, today) == (0, 1)


def test_age_on_uses_calendar_birthday() -> None:
    today = date(2026, 11, 17)
    assert age_on(None, today) is None
    assert age_on(date(2000, 11, 17), today) == 26
    assert age_on(date(2000, 11, 18), today) == 25


def test_new_patient_dashboard_has_empty_state(client: TestClient) -> None:
    register(client)

    response = client.get("/api/dashboard/summary")
    assert response.status_code == 200
    body = response.json()
    assert body["is_new"] is True
    assert body["games_played"] == 0
    assert body["current_streak"] == 0
    assert body["best_streak"] == 0
    assert body["active_days"] == 0
    assert body["total_minutes"] == 0
    assert body["daily_minutes"] == 0
    assert body["recent_activity"] == []
    assert len(body["weekly_activity"]) == 7
    assert all(point["value"] == 0 for point in body["weekly_activity"])


def test_dashboard_uses_real_completed_sessions(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    uid = user_id_for(session_factory, "eleanor@example.com")
    today = utcnow().date()

    add_completed(session_factory, uid, today, score=80, duration_seconds=600)
    add_completed(session_factory, uid, today, score=90, duration_seconds=300)
    add_completed(session_factory, uid, today - timedelta(days=1), score=70, duration_seconds=1200)
    with session_factory() as db:
        db.add(
            GameSession(
                user_id=uid,
                game_type="memory-match",
                game_name="Unfinished",
                difficulty="Easy",
                completed=False,
            )
        )
        db.commit()

    body = client.get("/api/dashboard/summary").json()
    assert body["is_new"] is False
    assert body["games_played"] == 3
    assert body["active_days"] == 2
    assert body["current_streak"] == 2
    assert body["best_streak"] == 2
    assert body["total_minutes"] == 35  # 600 + 300 + 1200 seconds
    assert body["daily_minutes"] == 15
    assert len(body["recent_activity"]) == 3
    assert body["recent_activity"][-1]["score"] == 70
    assert len(body["weekly_activity"]) == 7


def test_progress_reflects_only_completed_sessions(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)
    uid = user_id_for(session_factory, "eleanor@example.com")
    today = utcnow().date()

    add_completed(session_factory, uid, today, score=80, duration_seconds=600)
    add_completed(session_factory, uid, today - timedelta(days=1), score=60, duration_seconds=600)
    add_completed(session_factory, uid, today - timedelta(days=9), score=40, duration_seconds=600)

    body = client.get("/api/progress/summary?range=week").json()
    assert body["range"] == "week"
    assert body["sessions"] == 2
    assert body["average_score"] == 70
    assert body["total_minutes"] == 20
    assert body["current_streak"] == 2
    assert body["best_streak"] == 2
    assert any(skill["name"] == "Memory" for skill in body["skills"])
    assert any(item["id"] == "first-session" for item in body["milestones"])


def test_progress_rejects_invalid_range(client: TestClient) -> None:
    register(client)
    assert client.get("/api/progress/summary?range=year").status_code == 422


def test_dashboard_and_progress_require_auth(client: TestClient) -> None:
    assert client.get("/api/dashboard/summary").status_code == 401
    assert client.get("/api/progress/summary").status_code == 401
