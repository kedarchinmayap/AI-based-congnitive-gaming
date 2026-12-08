"""FastAPI application entry point."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import Base, engine
from app.routers import auth, dashboard, games, health, languages, nlp, profile, progress, sessions

# Import models so SQLAlchemy registers every table before create_all runs.
from app.models import (  # noqa: F401
    AuthSession,
    GameSession,
    GameSessionMetric,
    PatientProfile,
    User,
)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Validate production config, then add missing tables without resetting data."""
    settings.validate_production_settings()
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Privacy-preserving API for multilingual cognitive gaming and gentle progress tracking.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# /health is the conventional probe path; /api/health is the versioned client path.
app.include_router(health.router)
app.include_router(health.router, prefix=settings.api_prefix)

versioned_routers = [
    auth.router,
    profile.router,
    sessions.router,
    games.router,
    languages.router,
    nlp.router,
    dashboard.router,
    progress.router,
]
for router in versioned_routers:
    app.include_router(router, prefix=settings.api_prefix)


@app.get("/", tags=["meta"])
def root() -> dict[str, str]:
    """Return basic service metadata and a link to the interactive docs."""
    return {
        "service": settings.app_name,
        "version": settings.app_version,
        "docs": "/docs",
    }
