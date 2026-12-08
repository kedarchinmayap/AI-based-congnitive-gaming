"""Scoring and gentle difficulty adaptation for the six cognitive games.

These are gameplay heuristics only. They are not clinical assessments and make
no diagnostic, therapeutic or medical claims.
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime

from app.models import GameSession
from app.schemas import GameMetrics

# Comfortable completion times used by the time bonus and recommendations.
TARGET_SECONDS: dict[str, int] = {
    "memory-match": 420,
    "attention-sort": 300,
    "pattern-puzzle": 600,
    "word-recall": 300,
    "number-trail": 480,
    "story-order": 720,
}
DEFAULT_TARGET_SECONDS = 420

_DIFFICULTY_ORDER = ("Easy", "Medium", "Hard")


def _target_seconds(game_type: str) -> int:
    return TARGET_SECONDS.get(game_type, DEFAULT_TARGET_SECONDS)


def calculate_score(game_type: str, duration_seconds: int, metrics: GameMetrics) -> int:
    """Return an authoritative 0..1000 score derived from supplied metrics."""
    accuracy = metrics.correct / max(1, metrics.correct + metrics.incorrect)
    accuracy_score = round(800 * accuracy)
    completion_bonus = 200 if metrics.completed else 0

    target = _target_seconds(game_type)
    overtime = max(0, int(duration_seconds) - target)
    time_bonus = max(0, 50 - overtime // 30)

    return max(0, min(1000, accuracy_score + completion_bonus + time_bonus))


def _sort_key(session: GameSession) -> datetime:
    return session.completed_at or session.started_at or datetime.min


def _accuracy(session: GameSession) -> float:
    """Use stored metrics when present, otherwise fall back to legacy scores."""
    metric = session.metric
    if metric is not None:
        return metric.correct / max(1, metric.correct + metric.incorrect)
    return max(0.0, min(1.0, (session.score or 0) / 1000))


def _normalise_difficulty(value: str | None) -> str:
    lowered = (value or "").strip().lower()
    if lowered in {"easy", "medium", "hard"}:
        return lowered.capitalize()
    return "Medium"


def _step(difficulty: str, direction: int) -> str:
    index = _DIFFICULTY_ORDER.index(difficulty)
    return _DIFFICULTY_ORDER[max(0, min(len(_DIFFICULTY_ORDER) - 1, index + direction))]


def recommend_difficulty(sessions_with_metrics: Iterable[GameSession]) -> str:
    """Suggest one difficulty level per call from a patient's real sessions.

    Only completed sessions are considered. For each game type the five most
    recent sessions are used; missing metrics fall back to legacy scores.
    Returned values are ``Easy``, ``Medium`` or ``Hard`` so the API layer can
    expose the lowercase contract without changing this service contract.
    """
    by_type: dict[str, list[GameSession]] = {}
    for session in sessions_with_metrics:
        if not session.completed or session.game_type not in TARGET_SECONDS:
            continue
        by_type.setdefault(session.game_type, []).append(session)

    if not by_type:
        return "Medium"

    # The API calls this once per game type. If a caller supplies several, use
    # the game type of the most recent session so the result stays intuitive.
    all_completed = [session for sessions in by_type.values() for session in sessions]
    game_type = max(all_completed, key=_sort_key).game_type
    ordered = sorted(by_type[game_type], key=_sort_key)
    recent = ordered[-5:]
    current = _normalise_difficulty(recent[-1].difficulty)

    avg_accuracy = sum(_accuracy(session) for session in recent) / len(recent)
    avg_duration = sum(session.duration_seconds for session in recent) / len(recent)

    if avg_accuracy >= 0.85 and avg_duration <= _target_seconds(game_type):
        return _step(current, +1)
    if avg_accuracy < 0.55:
        return _step(current, -1)
    return current
