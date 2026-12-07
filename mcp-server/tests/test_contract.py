"""Contract tests: every MCP tool against the real API routers.

Runs with the backend's environment (it imports the FastAPI app), not the MCP
SDK: the tools are plain functions of an HTTP client, and FastAPI's TestClient
is that client. The database is an in-memory SQLite seeded with one user, a
personal token and a project with two finished experiments.

    cd mcp-server && ../backend/venv/Scripts/python -m pytest tests/test_contract.py
"""

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
for path in (ROOT / "backend", ROOT / "mcp-server"):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

import pandas as pd  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from db import models  # noqa: E402
from db.database import Base, get_db  # noqa: E402
from hcai_mcp import tools  # noqa: E402
from hcai_mcp.client import ApiError, AutoMLClient  # noqa: E402
from routers.auth import auth_router  # noqa: E402
from routers.dataset import project_router  # noqa: E402
from routers.prediction import prediction_router  # noqa: E402
from schemas import ProjectStatus  # noqa: E402
from services import api_tokens  # noqa: E402
from services.fairness import snapshot_groups  # noqa: E402


def write_run(folder: Path, accuracy: float, seed_rows: int, importance: dict):
    folder.mkdir(parents=True)
    metrics = {
        "evaluation": {
            "split": "test",
            "source": "holdout",
            "rows": seed_rows,
            "test_fraction": 0.2,
        },
        "accuracy": accuracy,
        "roc_auc": accuracy + 0.05,
        "roc_curve": {"fpr": [0, 1], "tpr": [0, 1]},
        "confusion_matrix": [[1, 0], [0, 1]],
        "class_names": ["0", "1"],
    }
    (folder / "metrics.json").write_text(json.dumps(metrics), encoding="utf-8")
    (folder / "leaderboard.json").write_text(
        json.dumps([{"model": "WeightedEnsemble_L2", "score_val": accuracy}]),
        encoding="utf-8",
    )
    (folder / "feature_importance.json").write_text(
        json.dumps(importance), encoding="utf-8"
    )


def write_groups(folder: Path):
    # Group "b" is planted to be wrong half of the time, group "a" never.
    train = pd.DataFrame({"sexo": ["a", "b"] * 20, "edad": range(40), "y": [0, 1] * 20})
    test = pd.DataFrame(
        {"sexo": ["a"] * 12 + ["b"] * 12, "edad": range(24), "y": [0, 1] * 12}
    )
    y_pred = list(test["y"][:12]) + [
        1 - v if i % 2 else v for i, v in enumerate(test["y"][12:])
    ]
    snapshot_groups(train, test, "y", y_pred, folder)


class ContractTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name)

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
        app.include_router(prediction_router, prefix="/datasets")
        app.dependency_overrides[get_db] = override_get_db

        write_run(base / "run1", 0.80, 200, {"edad": 0.3, "sexo": 0.1})
        write_run(base / "run2", 0.85, 200, {"edad": 0.2, "saldo": 0.4})
        write_groups(base / "run2")

        with Session() as db:
            user = models.User(email="alice@example.com", experience_level="Alto")
            db.add(user)
            db.flush()
            project = models.ProjectContext(
                name="Créditos",
                scope="test",
                criticality="high",
                file_path=str(base / "data.csv"),
                status=ProjectStatus.READY,
                model_path=str(base / "run2"),
                problem_type="binary",
                user_id=user.id,
            )
            db.add(project)
            db.flush()
            for column in ("sexo", "edad", "y"):
                db.add(
                    models.DataDictionary(
                        project_id=project.id,
                        column_name=column,
                        is_target=column == "y",
                    )
                )
            runs = []
            for folder, accuracy, seed in (("run1", 0.80, 42), ("run2", 0.85, 42)):
                run = models.Experiment(
                    project_id=project.id,
                    status="ready",
                    config={
                        "presets": "medium_quality",
                        "seed": seed,
                        "test_size": 0.2,
                    },
                    seed=seed,
                    model_path=str(base / folder),
                    problem_type="binary",
                    best_model="WeightedEnsemble_L2",
                    main_metric={
                        "metric": "accuracy",
                        "value": accuracy,
                        "higher_is_better": True,
                    },
                )
                db.add(run)
                runs.append(run)
            db.flush()
            project.active_experiment_id = runs[1].id
            db.commit()
            _, self.token = api_tokens.create_token(db, user.id, "pruebas")
            self.token_id = db.query(models.ApiToken).one().id
            self.project_id = project.id
            self.run1, self.run2 = runs[0].id, runs[1].id
            self.Session = Session

        self.app = app
        self.client = AutoMLClient(
            TestClient(app, headers={"Authorization": f"Bearer {self.token}"})
        )

    def test_list_projects_and_experiments(self):
        projects = tools.list_projects(self.client)["projects"]
        self.assertEqual([p["name"] for p in projects], ["Créditos"])
        self.assertEqual(projects[0]["active_experiment_id"], self.run2)

        experiments = tools.list_experiments(self.client, self.project_id)
        self.assertEqual(
            {e["id"] for e in experiments["experiments"]}, {self.run1, self.run2}
        )

    def test_get_experiment_drops_chart_data(self):
        detail = tools.get_experiment(self.client, self.project_id, self.run2)
        self.assertEqual(detail["test_metrics"], {"accuracy": 0.85, "roc_auc": 0.9})
        self.assertEqual(detail["top_features"][0]["feature"], "saldo")
        self.assertNotIn("roc_curve", json.dumps(detail))

    def test_compare_experiments_picks_best_on_the_same_test_set(self):
        result = tools.compare_experiments(
            self.client, self.project_id, [self.run1, self.run2]
        )
        self.assertTrue(result["comparable"])
        self.assertEqual(result["best"]["experiment_id"], self.run2)

        with self.Session() as db:
            run = db.get(models.Experiment, self.run1)
            run.config = {**run.config, "seed": 7}
            db.commit()
        result = tools.compare_experiments(
            self.client, self.project_id, [self.run1, self.run2]
        )
        self.assertFalse(result["comparable"])
        self.assertIn("mismo conjunto de test", result["warnings"][0])

        with self.assertRaises(ApiError):
            tools.compare_experiments(self.client, self.project_id, [self.run1])

    def test_group_analysis_names_the_worst_group(self):
        columns = tools.get_group_analysis(self.client, self.project_id, self.run2)
        self.assertIn("sexo", columns["available_columns"])
        self.assertTrue(columns["high_criticality"])
        report = tools.get_group_analysis(
            self.client, self.project_id, self.run2, "sexo"
        )["report"]
        self.assertEqual(report["worst_group"], "b")
        self.assertIsNotNone(report["demographic_parity_difference"])

    def test_start_training_uses_the_api_validation(self):
        with mock.patch("routers.dataset.run_experiment_training") as runner:
            started = tools.start_training(
                self.client,
                self.project_id,
                {"presets": "medium_quality", "time_limit": 60},
            )
            runner.assert_called_once_with(started["experiment_id"])
        status = tools.get_training_status(self.client, self.project_id)
        self.assertEqual(status["experiment_id"], started["experiment_id"])
        self.assertEqual(status["status"], "pending")

        # Same rules as the web form: a running training blocks a new one...
        with self.assertRaisesRegex(ApiError, "en marcha"):
            tools.start_training(self.client, self.project_id, {})

    def test_invalid_training_config_is_explained(self):
        with self.assertRaisesRegex(ApiError, "test_size"):
            tools.start_training(self.client, self.project_id, {"test_size": 0.9})
        with self.assertRaisesRegex(ApiError, "no sirve para este proyecto"):
            tools.start_training(self.client, self.project_id, {"eval_metric": "rmse"})

    def test_explain_prediction_reports_api_errors(self):
        with self.assertRaisesRegex(ApiError, "SHAP"):
            tools.explain_prediction(self.client, self.project_id, {"edad": 30})
        with self.assertRaisesRegex(ApiError, "fila"):
            tools.explain_prediction(self.client, self.project_id, {})

    def test_other_users_projects_look_missing(self):
        with self.assertRaisesRegex(ApiError, "no encontrado"):
            tools.get_experiment(self.client, self.project_id + 1, self.run1)

    def test_revoked_token_is_rejected(self):
        with self.Session() as db:
            api_tokens.revoke_token(db, db.query(models.User).one().id, self.token_id)
        with self.assertRaisesRegex(ApiError, "revocado"):
            tools.list_projects(self.client)


if __name__ == "__main__":
    unittest.main()
