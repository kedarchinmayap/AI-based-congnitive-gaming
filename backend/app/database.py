"""SQLAlchemy engine, session factory and FastAPI database dependency."""

from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


def _resolve_database_url(url: str) -> str:
    """Anchor relative SQLite paths to the backend directory, not the caller's cwd."""
    prefix = "sqlite:///./"
    if url.startswith(prefix):
        db_path = Path(__file__).resolve().parent.parent / url.removeprefix(prefix)
        return f"sqlite:///{db_path.as_posix()}"
    return url


settings = get_settings()

engine = create_engine(
    _resolve_database_url(settings.database_url),
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine, "connect")
def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
    """Make SQLite honour the ON DELETE CASCADE rules declared on the models.

    SQLite ignores foreign-key pragma by default per connection; this is a
    data-integrity hardening change only and does not alter any schema.
    """
    cursor = dbapi_connection.cursor()
    try:
        cursor.execute("PRAGMA foreign_keys=ON")
    finally:
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Declarative base for the data models added in later phases."""


def get_db() -> Generator[Session, None, None]:
    """Yield a database session and always close it after the request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
