"""Shared pytest fixtures using an isolated in-memory SQLite database."""

import os
from collections.abc import Callable, Generator

# Keep tests away from the development database file.
os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("SECRET_KEY", "test-secret-key")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.services import game_generation as game_generation_service
from app.services import llm as llm_service


@pytest.fixture(autouse=True)
def clear_llm_cache() -> None:
    """Keep the short-lived LLM dedupe cache isolated between tests."""
    llm_service.clear_request_cache()
    game_generation_service._RECENT_LLM_SIGNATURES.clear()


@pytest.fixture()
def session_factory() -> Generator[sessionmaker[Session], None, None]:
    """A fresh in-memory database for each test."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    try:
        yield factory
    finally:
        engine.dispose()


@pytest.fixture()
def make_client(session_factory: sessionmaker[Session]) -> Generator[Callable[[], TestClient], None, None]:
    """Build independent API clients sharing the same test database."""
    def override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    clients: list[TestClient] = []

    def make() -> TestClient:
        test_client = TestClient(app)
        clients.append(test_client)
        return test_client

    try:
        yield make
    finally:
        for test_client in clients:
            test_client.close()
        app.dependency_overrides.clear()


@pytest.fixture()
def client(make_client: Callable[[], TestClient]) -> TestClient:
    """Default single-client fixture."""
    return make_client()
