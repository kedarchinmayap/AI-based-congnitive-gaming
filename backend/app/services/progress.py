"""Progress calculations derived only from completed game sessions."""

from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import GameSession, utcnow
from app.schemas import (
    ActivityResponse,
    ChartPointResponse,
    DashboardResponse,
    MilestoneResponse,
    ProgressResponse,
    SkillResponse,
)

GAME_CATEGORY_LABELS = {
    "memory-match": "Memory",
    "attention-sort": "Attention",
    "pattern-puzzle": "Problem solving",
    "word-recall": "Language",
    "number-trail": "Attention",
    "story-order": "Language",
}

RANGE_DAYS = {"week": 7, "month": 30, "3 months": 90}


def completed_sessions(db: Session, user_id: int) -> list[GameSession]:
    """Return this patient's completed sessions, oldest first."""
    return list(
        db.scalars(
            select(GameSession)
            .where(GameSession.user_id == user_id, GameSession.completed.is_(True))
            .order_by(GameSession.completed_at)
        )
    )


def calculate_streaks(dates: set[date], today: date) -> tuple[int, int]:
    """Calculate current and best streaks across distinct activity dates."""
    best = 0
    run = 0
    previous: date | None = None
    for day in sorted(dates):
        run = run + 1 if previous and (day - previous).days == 1 else 1
        best = max(best, run)
        previous = day

    current = 0
    cursor = today if today in dates else today - timedelta(days=1)
    while cursor in dates:
        current += 1
        cursor -= timedelta(days=1)
    return current, best


def age_on(born: date | None, today: date) -> int | None:
    """Return whole years, or None when no date of birth was collected."""
    if born is None:
        return None
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))


def _minutes(sessions: list[GameSession]) -> int:
    return sum(session.duration_seconds for session in sessions) // 60


def _activity_feed(sessions: list[GameSession], limit: int = 5) -> list[ActivityResponse]:
    recent = [session for session in sessions if session.completed_at is not None]
    recent.reverse()

    feed: list[ActivityResponse] = []
    for session in recent[:limit]:
        completed_at = session.completed_at
        assert completed_at is not None
        feed.append(
            ActivityResponse(
                id=session.id,
                title=session.game_name,
                detail=f"Score {session.score} · {session.difficulty}",
                when=(
                    "Today"
                    if completed_at.date() == utcnow().date()
                    else completed_at.strftime("%d %b, %H:%M")
                ),
                game_type=session.game_type,
                score=session.score or 0,
                completed_at=completed_at,
            )
        )
    return feed


def _weekly_activity(sessions: list[GameSession], today: date) -> tuple[list[ChartPointResponse], int]:
    start = today - timedelta(days=today.weekday())
    points: list[ChartPointResponse] = []
    total = 0
    for offset in range(7):
        day = start + timedelta(days=offset)
        minutes = _minutes(
            [s for s in sessions if s.completed_at and s.completed_at.date() == day]
        )
        total += minutes
        points.append(ChartPointResponse(label=day.strftime("%a"), value=minutes))
    return points, total


def build_dashboard(
    db: Session,
    user_id: int,
    full_name: str,
    care_plan: str | None,
) -> DashboardResponse:
    """Assemble the dashboard payload for one patient."""
    today = utcnow().date()
    sessions = completed_sessions(db, user_id)
    dates = {s.completed_at.date() for s in sessions if s.completed_at}
    current_streak, best_streak = calculate_streaks(dates, today)
    weekly_activity, weekly_minutes = _weekly_activity(sessions, today)
    daily_minutes = _minutes(
        [s for s in sessions if s.completed_at and s.completed_at.date() == today]
    )

    return DashboardResponse(
        first_name=full_name.split()[0] if full_name.strip() else "there",
        is_new=not sessions,
        care_plan=care_plan or "Short, gentle practice whenever it suits you",
        games_played=len(sessions),
        current_streak=current_streak,
        best_streak=best_streak,
        active_days=len(dates),
        total_minutes=_minutes(sessions),
        daily_goal_minutes=get_settings().daily_goal_minutes,
        daily_minutes=daily_minutes,
        weekly_minutes=weekly_minutes,
        weekly_activity=weekly_activity,
        recent_activity=_activity_feed(sessions),
    )


def _scores_in_window(sessions: list[GameSession], start: date, end: date) -> list[int]:
    return [
        s.score
        for s in sessions
        if s.completed_at and start <= s.completed_at.date() <= end and s.score is not None
    ]


def _chart_for_range(
    sessions: list[GameSession], range_label: str, today: date
) -> list[ChartPointResponse]:
    if range_label == "week":
        return _weekly_activity(sessions, today)[0]

    points: list[ChartPointResponse] = []
    if range_label == "month":
        for index in range(4):
            end = today - timedelta(days=index * 7)
            start = end - timedelta(days=6)
            scores = _scores_in_window(sessions, start, end)
            value = round(sum(scores) / len(scores)) if scores else 0
            points.append(ChartPointResponse(label=f"W{4 - index}", value=value))
        points.reverse()
        return points

    for index in range(6):
        month_index = today.month - index
        year = today.year
        while month_index <= 0:
            month_index += 12
            year -= 1
        scores = [
            s.score
            for s in sessions
            if s.completed_at
            and s.completed_at.year == year
            and s.completed_at.month == month_index
            and s.score is not None
        ]
        value = round(sum(scores) / len(scores)) if scores else 0
        points.append(
            ChartPointResponse(label=date(year, month_index, 1).strftime("%b"), value=value)
        )
    points.reverse()
    return points


def _skills(sessions: list[GameSession]) -> list[SkillResponse]:
    grouped: dict[str, list[int]] = {}
    names: dict[str, str] = {}
    for session in sessions:
        if session.score is None:
            continue
        grouped.setdefault(session.game_type, []).append(session.score)
        names.setdefault(session.game_type, session.game_name)

    skills: list[SkillResponse] = []
    for game_type, scores in grouped.items():
        skills.append(
            SkillResponse(
                name=GAME_CATEGORY_LABELS.get(game_type, names[game_type]),
                score=round(sum(scores) / len(scores)),
                game_type=game_type,
            )
        )
    return sorted(skills, key=lambda item: item.score, reverse=True)


def _milestones(sessions: list[GameSession], current: int, best: int) -> list[MilestoneResponse]:
    milestones: list[MilestoneResponse] = []
    if sessions:
        milestones.append(
            MilestoneResponse(
                id="first-session",
                title="First session completed",
                detail="You took the first step — well done.",
                when="Completed",
            )
        )
    if current >= 7:
        milestones.append(
            MilestoneResponse(
                id="streak-7",
                title="7-day streak reached",
                detail="Practised every day for a full week.",
                when="Current",
            )
        )
    counts: dict[str, int] = {}
    names: dict[str, str] = {}
    for session in sessions:
        counts[session.game_type] = counts.get(session.game_type, 0) + 1
        names.setdefault(session.game_type, session.game_name)
    for game_type, count in counts.items():
        if count >= 5:
            milestones.append(
                MilestoneResponse(
                    id=f"sessions-{game_type}",
                    title=f"5 {names[game_type]} sessions",
                    detail="Regular practice in one activity.",
                    when=f"{count} sessions",
                )
            )
    if best >= 14:
        milestones.append(
            MilestoneResponse(
                id="streak-14",
                title="14-day streak reached",
                detail="Two full weeks of steady practice.",
                when="Best",
            )
        )
    return milestones[:3]


def build_progress(db: Session, user_id: int, range_label: str) -> ProgressResponse:
    """Assemble a real progress payload for the selected range."""
    range_label = range_label if range_label in RANGE_DAYS else "week"
    days = RANGE_DAYS[range_label]
    today = utcnow().date()
    sessions = completed_sessions(db, user_id)
    current, best = calculate_streaks({s.completed_at.date() for s in sessions if s.completed_at}, today)

    start = today - timedelta(days=days - 1)
    previous_end = start - timedelta(days=1)
    previous_start = previous_end - timedelta(days=days - 1)
    current_scores = _scores_in_window(sessions, start, today)
    previous_scores = _scores_in_window(sessions, previous_start, previous_end)

    average = round(sum(current_scores) / len(current_scores)) if current_scores else 0
    previous_average = (
        round(sum(previous_scores) / len(previous_scores)) if previous_scores else 0
    )
    improvement = (
        round((average - previous_average) / previous_average * 100)
        if previous_average > 0
        else 0
    )
    period_sessions = [
        s for s in sessions if s.completed_at and start <= s.completed_at.date() <= today
    ]
    active_days = len({s.completed_at.date() for s in period_sessions if s.completed_at})

    return ProgressResponse(
        range=range_label,
        average_score=average,
        improvement=improvement,
        sessions=len(period_sessions),
        consistency=round(active_days / days * 100),
        current_streak=current,
        best_streak=best,
        total_minutes=_minutes(period_sessions),
        chart=_chart_for_range(sessions, range_label, today),
        skills=_skills(period_sessions),
        milestones=_milestones(period_sessions, current, best),
    )
