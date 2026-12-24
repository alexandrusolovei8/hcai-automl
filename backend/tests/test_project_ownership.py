"""A user must never see or use another user's projects.

Builds the real routers on an in-memory SQLite database. User A owns a trained
project; user B calls every project endpoint with A's project id and must get
404, as if the project did not exist.
"""

import os
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
# Never used: get_db is overridden with an in-memory SQLite database below.
os.environ.setdefault("DATABASE_URL", "sqlite://")

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from db import models  # noqa: E402
from db.database import Base, get_db  # noqa: E402
from routers.dataset import project_router  # noqa: E402
from routers.prediction import prediction_router  # noqa: E402
from schemas import ProjectStatus  # noqa: E402
from services.auth_utils import create_access_token  # noqa: E402

# (method, path template, request kwargs) for every endpoint that takes a project id.
PROJECT_ROUTES = [
    ("DELETE", "/dataset/{project_id}", {}),
    ("POST", "/dataset/{project_id}/train", {}),
    ("GET", "/dataset/{project_id}/status", {}),
    ("GET", "/dataset/{project_id}/experiments", {}),
    ("GET", "/dataset/{project_id}/experiments/{experiment_id}", {}),
    ("GET", "/dataset/{project_id}/experiments/{experiment_id}/groups", {}),
    ("POST", "/dataset/{project_id}/experiments/{experiment_id}/activate", {}),
    ("POST", "/dataset/{project_id}/experiments/{experiment_id}/cancel", {}),
    ("DELETE", "/dataset/{project_id}/experiments/{experiment_id}", {}),
    ("GET", "/datasets/{project_id}/metrics", {}),
    ("GET", "/datasets/{project_id}/best-model", {}),
    ("GET", "/datasets/{project_id}/feature-importance", {}),
    (
        "POST",
        "/datasets/{project_id}/predict-batch",
        {"files": {"file": ("input.csv", b"feature\n1\n", "text/csv")}},
    ),
    ("GET", "/datasets/{project_id}/input-schema", {}),
    ("POST", "/datasets/{project_id}/predict-one", {"json": {"feature": 1}}),
    ("POST", "/datasets/predict/explain/{project_id}", {"json": {"feature": 1}}),
    ("GET", "/datasets/predict/explain/{project_id}/cost", {}),
    ("GET", "/datasets/predict/get-data-dictionary/{project_id}", {}),
]


def build_app():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app = FastAPI()
    app.include_router(project_router, prefix="/dataset")
    app.include_router(prediction_router, prefix="/datasets")
    app.dependency_overrides[get_db] = override_get_db
    return app, TestingSession


class ProjectOwnershipTests(unittest.TestCase):
    def setUp(self):
        self.app, Session = build_app()
        with Session() as db:
            alice = models.User(email="alice@example.com", experience_level="Alto")
            bob = models.User(email="bob@example.com", experience_level="Alto")
            db.add_all([alice, bob])
            db.flush()
            project = models.ProjectContext(
                name="Proyecto de Alice",
                scope="test",
                criticality="low",
                file_path="unused.csv",
                status=ProjectStatus.READY,
                model_path="unused-model-dir",
                problem_type="binary",
                user_id=alice.id,
            )
            db.add(project)
            db.flush()
            db.add(
                models.DataDictionary(
                    project_id=project.id, column_name="feature", is_target=False
                )
            )
            experiment = models.Experiment(
                project_id=project.id,
                status="ready",
                config={},
                model_path="unused-model-dir",
                problem_type="binary",
            )
            db.add(experiment)
            db.flush()
            project.active_experiment_id = experiment.id
            db.commit()
            self.project_id = project.id
            self.experiment_id = experiment.id

    def client_for(self, email):
        client = TestClient(self.app)
        client.cookies.set(
            "session_token", create_access_token({"sub": email, "exp_level": "Alto"})
        )
        return client

    def test_every_project_route_is_covered(self):
        routes = {
            (method, route.path)
            for route in self.app.routes
            if "{project_id}" in getattr(route, "path", "")
            for method in route.methods
        }
        self.assertEqual(routes, {(method, path) for method, path, _ in PROJECT_ROUTES})

    def test_other_user_gets_404_on_every_project_route(self):
        bob = self.client_for("bob@example.com")
        for method, template, kwargs in PROJECT_ROUTES:
            with self.subTest(route=f"{method} {template}"):
                url = template.format(
                    project_id=self.project_id, experiment_id=self.experiment_id
                )
                response = bob.request(method, url, **kwargs)
                self.assertEqual(response.status_code, 404, response.text)
                self.assertEqual(response.json()["detail"], "Proyecto no encontrado")

    def test_owner_can_read_own_project(self):
        alice = self.client_for("alice@example.com")
        status = alice.get(f"/dataset/{self.project_id}/status")
        self.assertEqual(status.status_code, 200)
        self.assertIn("error_message", status.json())
        dictionary = alice.get(
            f"/datasets/predict/get-data-dictionary/{self.project_id}"
        )
        self.assertEqual(dictionary.status_code, 200)
        self.assertEqual(dictionary.json()[0]["column_name"], "feature")

    def test_ready_models_lists_only_own_projects(self):
        alice = self.client_for("alice@example.com")
        response = alice.get("/datasets/ready-models")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([p["id"] for p in response.json()], [self.project_id])

        bob = self.client_for("bob@example.com")
        empty = bob.get("/datasets/ready-models")
        self.assertEqual((empty.status_code, empty.json()), (200, []))

    def test_save_configuration_sets_owner(self):
        bob = self.client_for("bob@example.com")
        response = bob.post(
            "/dataset/save-configuration",
            json={
                "name": "Proyecto de Bob",
                "scope": "test",
                "criticality": "low",
                # OpenML projects need no uploaded file.
                "file_path": "",
                "openml_task_id": 31,
                "columns": [],
            },
        )
        self.assertEqual(response.status_code, 200, response.text)
        new_id = response.json()["project_id"]

        self.assertEqual(bob.get(f"/dataset/{new_id}/status").status_code, 200)
        alice = self.client_for("alice@example.com")
        self.assertEqual(alice.get(f"/dataset/{new_id}/status").status_code, 404)


if __name__ == "__main__":
    unittest.main()
