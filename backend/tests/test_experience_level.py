"""Registering with a level and switching it from the navigation bar."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from test_experiments import make_session

from db.database import get_db
from routers.auth import auth_router

PASSWORD = "una-clave-larga-1"


@pytest.fixture
def client():
    Session = make_session()

    def override_get_db():
        with Session() as db:
            yield db

    app = FastAPI()
    app.include_router(auth_router, prefix="/auth")
    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app)


def register(client, level):
    return client.post(
        "/auth/register-user",
        json={
            "email": "ana@example.com",
            "name": "Ana",
            "last_name": "García",
            "age": 30,
            "experience_level": level,
            "password": PASSWORD,
        },
    )


def test_switching_level_is_saved_and_renews_the_session(client):
    assert register(client, "Bajo").status_code in (200, 201)
    login = client.post(
        "/auth/login", json={"email": "ana@example.com", "password": PASSWORD}
    )
    assert login.status_code == 200, login.text

    response = client.patch("/auth/me", json={"experience_level": "Alto"})
    assert response.status_code == 200, response.text
    assert response.json()["experience_level"] == "Alto"
    assert "session_token" in response.headers["set-cookie"]
    assert client.get("/auth/me").json()["experience_level"] == "Alto"


def test_unknown_level_is_refused(client):
    assert register(client, "Experto").status_code == 422
    register(client, "Bajo")
    client.post("/auth/login", json={"email": "ana@example.com", "password": PASSWORD})
    assert (
        client.patch("/auth/me", json={"experience_level": "Experto"}).status_code
        == 422
    )


def test_switching_needs_a_session(client):
    assert (
        client.patch("/auth/me", json={"experience_level": "Alto"}).status_code == 401
    )
