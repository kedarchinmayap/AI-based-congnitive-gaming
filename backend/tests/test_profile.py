"""Tests for patient profile retrieval and editing."""

from datetime import date

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models import PatientProfile, User

from .test_auth import register


def test_new_patient_starts_with_a_profile(client: TestClient) -> None:
    register(client)

    response = client.get("/api/profile")
    assert response.status_code == 200
    body = response.json()
    assert body["full_name"] == "Eleanor Hayes"
    assert "password" not in str(body)
    assert body["preferred_language"] == "English"
    assert body["age"] is None
    assert "created_at" in body


def test_profile_can_be_edited_and_persisted(
    client: TestClient, session_factory: sessionmaker[Session]
) -> None:
    register(client)

    response = client.patch(
        "/api/profile",
        json={
            "full_name": "Eleanor J. Hayes",
            "preferred_language": "Spanish",
            "phone": "555-0100",
            "date_of_birth": "1950-06-15",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["full_name"] == "Eleanor J. Hayes"
    assert body["preferred_language"] == "Spanish"
    assert body["phone"] == "555-0100"
    assert body["age"] > 0

    with session_factory() as db:
        profile = db.scalar(select(PatientProfile))
        assert profile is not None
        assert profile.full_name == "Eleanor J. Hayes"
        assert profile.preferred_language == "Spanish"
        assert profile.date_of_birth == date(1950, 6, 15)

    assert client.get("/api/profile").json()["full_name"] == "Eleanor J. Hayes"


def test_partial_update_only_changes_supplied_fields(client: TestClient) -> None:
    register(client)

    response = client.patch("/api/profile", json={"preferred_language": "French"})
    assert response.status_code == 200
    body = response.json()
    assert body["preferred_language"] == "French"
    assert body["full_name"] == "Eleanor Hayes"


def test_profile_update_validates_input(client: TestClient) -> None:
    register(client)

    assert client.patch("/api/profile", json={"full_name": ""}).status_code == 422
    assert client.patch("/api/profile", json={"caregiver_email": "bad"}).status_code == 422


def test_profile_requires_authentication(client: TestClient) -> None:
    assert client.get("/api/profile").status_code == 401
    assert client.patch("/api/profile", json={"full_name": "X"}).status_code == 401


def test_profile_is_owned_by_one_user(
    make_client, session_factory: sessionmaker[Session]
) -> None:
    register(make_client(), email="one@example.com", full_name="First Patient")
    second = make_client()
    register(second, email="two@example.com", full_name="Second Patient")

    with session_factory() as db:
        profiles = db.scalars(select(PatientProfile)).all()
        assert len(profiles) == 2
        users = db.scalars(select(User)).all()
        assert {p.user_id for p in profiles} == {u.id for u in users}
