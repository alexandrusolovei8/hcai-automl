"""Personal API tokens: only the hash is stored, a token works as Bearer until
revoked, and tokens can only be managed from the browser session."""

import os
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from db import models  # noqa: E402
from db.database import Base, get_db  # noqa: E402
from routers.auth import auth_router  # noqa: E402
from routers.dataset import project_router  # noqa: E402
from services import api_tokens  # noqa: E402
from services.auth_utils import create_access_token  # noqa: E402


def build_app():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    def override_get_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app = FastAPI()
    app.include_router(auth_router, prefix="/auth")
    app.include_router(project_router, prefix="/dataset")
    app.dependency_overrides[get_db] = override_get_db
    return app, Session


class ApiTokenTests(unittest.TestCase):
    def setUp(self):
        self.app, self.Session = build_app()
        with self.Session() as db:
            db.add_all(
                [
                    models.User(
                        name="Alice",
                        last_name="A",
                        age=30,
                        email="alice@example.com",
                        experience_level="Alto",
                    ),
                    models.User(email="bob@example.com", experience_level="Bajo"),
                ]
            )
            db.commit()

    def browser(self, email="alice@example.com"):
        client = TestClient(self.app)
        client.cookies.set(
            "session_token", create_access_token({"sub": email, "exp_level": "Alto"})
        )
        return client

    def bearer(self, token):
        return TestClient(self.app, headers={"Authorization": f"Bearer {token}"})

    def create(self, name="Claude Desktop", email="alice@example.com"):
        response = self.browser(email).post("/auth/tokens", json={"name": name})
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_token_is_shown_once_and_only_its_hash_is_stored(self):
        created = self.create()
        token = created["token"]
        self.assertTrue(token.startswith(api_tokens.TOKEN_PREFIX))
        self.assertTrue(token.startswith(created["prefix"]))
        with self.Session() as db:
            row = db.query(models.ApiToken).one()
            self.assertEqual(row.token_hash, api_tokens.hash_token(token))
            self.assertNotIn(token, (row.token_hash, row.prefix, row.name))

        listed = self.browser().get("/auth/tokens").json()
        self.assertEqual([t["name"] for t in listed], ["Claude Desktop"])
        self.assertNotIn("token", listed[0])

    def test_bearer_token_authenticates_as_its_owner_until_revoked(self):
        created = self.create()
        client = self.bearer(created["token"])
        self.assertEqual(client.get("/dataset/projects").status_code, 200)
        self.assertEqual(client.get("/auth/me").json()["email"], "alice@example.com")
        with self.Session() as db:
            self.assertIsNotNone(db.query(models.ApiToken).one().last_used_at)

        revoke = self.browser().delete(f"/auth/tokens/{created['id']}")
        self.assertEqual(revoke.status_code, 204)
        self.assertEqual(client.get("/dataset/projects").status_code, 401)
        self.assertEqual(self.browser().get("/auth/tokens").json(), [])

    def test_wrong_or_malformed_tokens_are_rejected(self):
        self.create()
        for header in [
            "Bearer hcai_not-a-real-token",
            "Bearer something-else",
            "Basic abc",
            "Bearer ",
        ]:
            with self.subTest(header=header):
                client = TestClient(self.app, headers={"Authorization": header})
                self.assertEqual(client.get("/dataset/projects").status_code, 401)

    def test_a_token_cannot_manage_tokens(self):
        client = self.bearer(self.create()["token"])
        self.assertEqual(client.get("/auth/tokens").status_code, 401)
        self.assertEqual(
            client.post("/auth/tokens", json={"name": "otro"}).status_code, 401
        )

    def test_users_cannot_revoke_each_others_tokens(self):
        created = self.create()
        response = self.browser("bob@example.com").delete(
            f"/auth/tokens/{created['id']}"
        )
        self.assertEqual(response.status_code, 404)
        self.assertEqual(
            self.bearer(created["token"]).get("/dataset/projects").status_code, 200
        )

    def test_blank_names_and_too_many_tokens_are_refused(self):
        browser = self.browser()
        self.assertEqual(
            browser.post("/auth/tokens", json={"name": "   "}).status_code, 422
        )
        for i in range(api_tokens.MAX_ACTIVE_TOKENS):
            self.create(name=f"token {i}")
        response = browser.post("/auth/tokens", json={"name": "uno más"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("Revoca", response.json()["detail"])


if __name__ == "__main__":
    unittest.main()
