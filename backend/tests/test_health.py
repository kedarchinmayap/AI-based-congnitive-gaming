"""Tests for the service metadata and health-check endpoints."""

from fastapi.testclient import TestClient


def test_root_returns_service_metadata(client: TestClient) -> None:
    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["version"] == "0.1.0"
    assert response.json()["docs"] == "/docs"


def test_versioned_health_endpoint_reports_ok(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "Dementia AI Cognitive Gaming API",
        "version": "0.1.0",
        "database": "connected",
    }


def test_unversioned_health_probe_is_available(client: TestClient) -> None:
    assert client.get("/health").status_code == 200
