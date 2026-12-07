"""Experiments: a project keeps every training run, each with its configuration.

The API tests replace the background training with a stub; the training tests
replace AutoGluon (``services.automl.fit_*``) with a fake result, so they run in
milliseconds. Real AutoGluon runs live in test_automl.py (marked slow).
"""

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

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
from routers import dataset as dataset_router  # noqa: E402
from schemas import ProjectStatus  # noqa: E402
from services import automl, dataset_training  # noqa: E402
from services.auth_utils import create_access_token  # noqa: E402
from services.fairness import snapshot_groups  # noqa: E402


def make_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False)


def add_project(db, user_id, **values):
    values.setdefault("file_path", "unused.csv")
    project = models.ProjectContext(
        name="p",
        scope="s",
        criticality="low",
        status=ProjectStatus.PENDING,
        user_id=user_id,
        **values,
    )
    db.add(project)
    db.flush()
    db.add_all(
        [
            models.DataDictionary(project_id=project.id, column_name="edad"),
            models.DataDictionary(project_id=project.id, column_name="ingresos"),
            models.DataDictionary(
                project_id=project.id, column_name="riesgo", is_target=True
            ),
        ]
    )
    db.commit()
    return project


class ExperimentApiTests(unittest.TestCase):
    def setUp(self):
        self.Session = make_session()

        def override_get_db():
            db = self.Session()
            try:
                yield db
            finally:
                db.close()

        app = FastAPI()
        app.include_router(dataset_router.project_router, prefix="/dataset")
        app.dependency_overrides[get_db] = override_get_db

        # Background training is not run here: only the API around it.
        patcher = mock.patch.object(dataset_router, "run_experiment_training")
        self.run_training = patcher.start()
        self.addCleanup(patcher.stop)

        with self.Session() as db:
            user = models.User(email="ana@example.com", experience_level="Alto")
            db.add(user)
            db.commit()
            self.project_id = add_project(db, user.id, problem_type="classification").id

        self.client = TestClient(app)
        self.client.cookies.set(
            "session_token",
            create_access_token({"sub": "ana@example.com", "exp_level": "Alto"}),
        )
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def url(self, suffix=""):
        return f"/dataset/{self.project_id}{suffix}"

    def set_experiment(self, experiment_id, **values):
        with self.Session() as db:
            experiment = db.get(models.Experiment, experiment_id)
            for key, value in values.items():
                setattr(experiment, key, value)
            db.commit()

    def finish(self, experiment_id, name):
        folder = Path(self.tmp.name) / name
        folder.mkdir()
        (folder / "metrics.json").write_text('{"accuracy": 0.9}')
        (folder / "leaderboard.json").write_text('[{"model": "LightGBM"}]')
        self.set_experiment(
            experiment_id, status="ready", model_path=str(folder), problem_type="binary"
        )
        return folder

    def test_train_without_body_uses_default_config(self):
        response = self.client.post(self.url("/train"))
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["status"], "pending")
        self.run_training.assert_called_once_with(body["experiment_id"])

        detail = self.client.get(self.url(f"/experiments/{body['experiment_id']}"))
        config = detail.json()["config"]
        self.assertEqual(config["presets"], "medium_quality")
        self.assertEqual(config["seed"], 42)
        self.assertEqual(config["test_size"], 0.2)

    def test_two_runs_with_different_configs_are_both_kept(self):
        first = self.client.post(self.url("/train")).json()["experiment_id"]
        self.finish(first, "a")
        second = self.client.post(
            self.url("/train"),
            json={"presets": "good_quality", "time_limit": 60, "seed": 7},
        ).json()["experiment_id"]
        self.finish(second, "b")

        listed = self.client.get(self.url("/experiments")).json()
        self.assertEqual([e["id"] for e in listed], [second, first])
        self.assertEqual(listed[0]["config"]["presets"], "good_quality")
        self.assertEqual(listed[0]["seed"], 7)
        self.assertEqual(listed[1]["config"]["presets"], "medium_quality")

        detail = self.client.get(self.url(f"/experiments/{first}")).json()
        self.assertEqual(detail["metrics"], {"accuracy": 0.9})
        self.assertEqual(detail["leaderboard"], [{"model": "LightGBM"}])

    def test_only_one_training_at_a_time(self):
        self.client.post(self.url("/train"))
        response = self.client.post(self.url("/train"))
        self.assertEqual(response.status_code, 409)
        self.assertIn("Ya hay un entrenamiento en marcha", response.json()["detail"])

    def test_invalid_configs_explain_what_is_wrong(self):
        cases = [
            ({"eval_metric": "rmse_typo"}, 400, "no sirve para este proyecto"),
            ({"eval_metric": "root_mean_squared_error"}, 400, "no sirve"),
            ({"excluded_columns": ["riesgo"]}, 400, "No puedes excluir"),
            ({"excluded_columns": ["no_existe"]}, 400, "no están en el dataset"),
            ({"excluded_columns": ["edad", "ingresos"]}, 400, "al menos una columna"),
            ({"prediction_length": 5}, 400, "solo se usa en series"),
            ({"time_limit": 5}, 422, None),
            ({"test_size": 0.9}, 422, None),
            ({"presets": "extreme_quality"}, 422, None),
            ({"excluded_model_types": ["SVM"]}, 422, None),
        ]
        for body, status, message in cases:
            with self.subTest(body=body):
                response = self.client.post(self.url("/train"), json=body)
                self.assertEqual(response.status_code, status, response.text)
                if message:
                    self.assertIn(message, response.json()["detail"])
        self.run_training.assert_not_called()

    def test_valid_expert_config_is_stored(self):
        body = {
            "presets": "high_quality",
            "time_limit": 300,
            "eval_metric": "f1",
            "excluded_model_types": ["NN_TORCH", "FASTAI"],
            "test_size": 0.3,
            "seed": 123,
            "excluded_columns": ["edad"],
        }
        experiment_id = self.client.post(self.url("/train"), json=body).json()[
            "experiment_id"
        ]
        config = self.client.get(self.url(f"/experiments/{experiment_id}")).json()[
            "config"
        ]
        for key, value in body.items():
            self.assertEqual(config[key], value)

    def test_status_reports_latest_experiment_progress(self):
        experiment_id = self.client.post(
            self.url("/train"), json={"time_limit": 60}
        ).json()["experiment_id"]
        self.set_experiment(
            experiment_id,
            status="training",
            stage="fitting",
            current_model="CatBoost",
            models_done=3,
            models_total=10,
        )
        status = self.client.get(self.url("/status")).json()
        self.assertEqual(status["experiment_id"], experiment_id)
        self.assertEqual(status["status"], "training")
        self.assertEqual(
            {
                k: status["progress"][k]
                for k in (
                    "stage",
                    "current_model",
                    "models_done",
                    "models_total",
                    "time_limit",
                )
            },
            {
                "stage": "fitting",
                "current_model": "CatBoost",
                "models_done": 3,
                "models_total": 10,
                "time_limit": 60,
            },
        )

    def test_status_without_experiments_is_pending(self):
        status = self.client.get(self.url("/status"))
        self.assertEqual(status.status_code, 200)
        self.assertEqual(status.json()["status"], "pending")
        self.assertIsNone(status.json()["experiment_id"])

    def test_cancel_only_while_running(self):
        experiment_id = self.client.post(self.url("/train")).json()["experiment_id"]
        response = self.client.post(self.url(f"/experiments/{experiment_id}/cancel"))
        self.assertEqual(response.status_code, 200)
        with self.Session() as db:
            self.assertTrue(db.get(models.Experiment, experiment_id).cancel_requested)

        self.set_experiment(experiment_id, status="cancelled")
        again = self.client.post(self.url(f"/experiments/{experiment_id}/cancel"))
        self.assertEqual(again.status_code, 409)

    def test_activate_switches_the_model_used_for_predictions(self):
        first = self.client.post(self.url("/train")).json()["experiment_id"]
        first_folder = self.finish(first, "a")
        second = self.client.post(self.url("/train")).json()["experiment_id"]
        self.finish(second, "b")

        response = self.client.post(self.url(f"/experiments/{first}/activate"))
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["is_active"])
        with self.Session() as db:
            project = db.get(models.ProjectContext, self.project_id)
            self.assertEqual(project.active_experiment_id, first)
            self.assertEqual(project.model_path, str(first_folder))
            self.assertEqual(project.status, ProjectStatus.READY)

    def test_failed_experiment_cannot_be_activated(self):
        experiment_id = self.client.post(self.url("/train")).json()["experiment_id"]
        self.set_experiment(experiment_id, status="failed")
        response = self.client.post(self.url(f"/experiments/{experiment_id}/activate"))
        self.assertEqual(response.status_code, 400)

    def test_delete_rules(self):
        active = self.client.post(self.url("/train")).json()["experiment_id"]
        self.finish(active, "a")
        self.client.post(self.url(f"/experiments/{active}/activate"))
        other = self.client.post(self.url("/train")).json()["experiment_id"]

        running = self.client.delete(self.url(f"/experiments/{other}"))
        self.assertEqual(running.status_code, 409)

        folder = self.finish(other, "b")
        in_use = self.client.delete(self.url(f"/experiments/{active}"))
        self.assertEqual(in_use.status_code, 400)
        self.assertIn("Activa otro experimento", in_use.json()["detail"])

        deleted = self.client.delete(self.url(f"/experiments/{other}"))
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(folder.exists())
        self.assertEqual(
            self.client.get(self.url(f"/experiments/{other}")).status_code, 404
        )

    def test_experiment_of_another_project_is_not_found(self):
        with self.Session() as db:
            other = add_project(db, None)
            experiment = models.Experiment(
                project_id=other.id, status="ready", config={}
            )
            db.add(experiment)
            db.commit()
            foreign_id = experiment.id
        response = self.client.get(self.url(f"/experiments/{foreign_id}"))
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["detail"], "Experimento no encontrado")

    def test_detail_has_importance_and_prediction_time_of_best_model(self):
        experiment_id = self.client.post(self.url("/train")).json()["experiment_id"]
        folder = self.finish(experiment_id, "a")
        (folder / "feature_importance.json").write_text('{"edad": 0.3}')
        (folder / "leaderboard.json").write_text(
            '[{"model": "WeightedEnsemble_L2", "pred_time_test": 0.4},'
            ' {"model": "LightGBM", "pred_time_test": 0.1}]'
        )
        self.set_experiment(experiment_id, best_model="WeightedEnsemble_L2")

        detail = self.client.get(self.url(f"/experiments/{experiment_id}")).json()
        self.assertEqual(detail["feature_importance"], {"edad": 0.3})
        self.assertEqual(detail["prediction_seconds"], 0.4)

    def test_projects_lists_only_own_projects_with_experiment_counts(self):
        first = self.client.post(self.url("/train")).json()["experiment_id"]
        self.finish(first, "a")
        self.client.post(self.url("/train"))
        with self.Session() as db:
            add_project(db, None)  # nobody's project: not listed

        projects = self.client.get("/dataset/projects").json()
        self.assertEqual([p["id"] for p in projects], [self.project_id])
        self.assertEqual(projects[0]["experiments"], 2)
        self.assertEqual(projects[0]["ready_experiments"], 1)

    def test_groups_list_columns_then_report_one(self):
        experiment_id = self.client.post(self.url("/train")).json()["experiment_id"]
        folder = self.finish(experiment_id, "a")
        (folder / "metrics.json").write_text('{"class_names": ["no", "si"]}')
        data = pd.DataFrame(
            {"sexo": ["h"] * 20 + ["m"] * 20, "y": ["si", "no"] * 20},
        )
        y_pred = ["si", "no"] * 10 + ["no"] * 20  # never "si" for "m"
        snapshot_groups(data, data, "y", y_pred, folder)

        url = self.url(f"/experiments/{experiment_id}/groups")
        listing = self.client.get(url).json()
        self.assertEqual(listing["available"], ["sexo"])
        self.assertEqual(listing["suggested"], ["sexo"])
        self.assertIsNone(listing["report"])

        report = self.client.get(url, params={"column": "sexo"}).json()["report"]
        self.assertEqual(report["positive_class"], "si")
        self.assertAlmostEqual(report["demographic_parity_difference"], 0.5)
        self.assertAlmostEqual(report["equal_opportunity_difference"], 1.0)
        self.assertEqual([g["group"] for g in report["groups"] if g["worst"]], ["m"])

        bad = self.client.get(url, params={"column": "nope"})
        self.assertEqual(bad.status_code, 400)

    def test_groups_of_runs_without_group_file_are_empty(self):
        experiment_id = self.client.post(self.url("/train")).json()["experiment_id"]
        self.finish(experiment_id, "a")
        body = self.client.get(self.url(f"/experiments/{experiment_id}/groups")).json()
        self.assertEqual(body["available"], [])
        self.assertFalse(body["high_criticality"])

    def test_training_options_list_metrics_per_problem_type(self):
        options = self.client.get("/dataset/training-options").json()
        self.assertIn("roc_auc", options["eval_metrics"]["binary"])
        self.assertNotIn("good_quality", options["time_series_presets"])
        self.assertEqual(options["defaults"]["seed"], 42)


class FakeReporterFit:
    """Stands in for automl.fit_tabular: reports progress like AutoGluon would."""

    def __init__(self, metrics=None, cancel=False):
        self.metrics = metrics or {"roc_auc": 0.88, "accuracy": 0.8}
        self.cancel = cancel
        self.configs = []

    def __call__(self, train, test, label, config, save_path, *, reporter, **kwargs):
        self.configs.append((config, len(train), len(test), kwargs["evaluation"]))
        Path(save_path).mkdir(parents=True, exist_ok=True)
        reporter.stage(automl.STAGE_FITTING)
        reporter.models_planned(4)
        reporter.model_started("LightGBM")
        reporter.model_finished(["LightGBM"])
        if self.cancel:
            raise automl.TrainingCancelled()
        return automl.FitResult(
            predictor=None,
            problem_type="binary",
            metrics=self.metrics,
            best_model="LightGBM",
            models_trained=1,
        )


class ExperimentTrainingTests(unittest.TestCase):
    def setUp(self):
        self.Session = make_session()
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        data = pd.DataFrame(
            {
                "edad": range(50),
                "ingresos": range(50, 100),
                "riesgo": ["alto", "bajo"] * 25,
            }
        )
        csv = Path(self.tmp.name) / "data.csv"
        data.to_csv(csv, index=False)

        for target, value in [
            ("SessionLocal", self.Session),
            ("BASE_DIR", Path(self.tmp.name)),
        ]:
            patcher = mock.patch.object(dataset_training, target, value)
            patcher.start()
            self.addCleanup(patcher.stop)

        with self.Session() as db:
            self.project_id = add_project(
                db, None, problem_type="classification", file_path=str(csv)
            ).id

    def new_experiment(self, **config):
        with self.Session() as db:
            experiment = models.Experiment(
                project_id=self.project_id, status="pending", config=config
            )
            db.add(experiment)
            db.commit()
            return experiment.id

    def get(self, model, key):
        with self.Session() as db:
            return db.get(model, key)

    def train(self, experiment_id, fake):
        with mock.patch.object(automl, "fit_tabular", fake):
            dataset_training.run_experiment_training(experiment_id)

    def test_success_records_results_and_activates_model(self):
        fake = FakeReporterFit()
        experiment_id = self.new_experiment(seed=7, test_size=0.3)
        self.train(experiment_id, fake)

        experiment = self.get(models.Experiment, experiment_id)
        self.assertEqual(experiment.status, "ready")
        self.assertEqual(experiment.best_model, "LightGBM")
        self.assertEqual(experiment.seed, 7)
        self.assertEqual(experiment.models_done, 1)
        self.assertEqual(experiment.models_total, 4)
        self.assertEqual(
            experiment.main_metric,
            {"metric": "roc_auc", "value": 0.88, "higher_is_better": True},
        )
        self.assertIsNotNone(experiment.fit_seconds)
        self.assertTrue(
            experiment.model_path.endswith(
                f"project_{self.project_id}/experiment_{experiment_id}"
            )
        )

        project = self.get(models.ProjectContext, self.project_id)
        self.assertEqual(project.status, ProjectStatus.READY)
        self.assertEqual(project.active_experiment_id, experiment_id)
        self.assertEqual(project.model_path, experiment.model_path)
        self.assertEqual(project.problem_type, "binary")

        config, train_rows, test_rows, evaluation = fake.configs[0]
        self.assertEqual((train_rows, test_rows), (35, 15))
        self.assertEqual(evaluation["test_fraction"], 0.3)

    def test_same_seed_gives_same_split(self):
        first, second = FakeReporterFit(), FakeReporterFit()
        captured = []

        def capture(fake):
            def wrapped(train, test, *args, **kwargs):
                captured.append(list(test.index))
                return fake(train, test, *args, **kwargs)

            return wrapped

        self.train(self.new_experiment(seed=3), capture(first))
        self.train(self.new_experiment(seed=3), capture(second))
        self.train(self.new_experiment(seed=4), capture(FakeReporterFit()))
        self.assertEqual(captured[0], captured[1])
        self.assertNotEqual(captured[0], captured[2])

    def test_failed_rerun_keeps_previous_model_serving(self):
        good = self.new_experiment()
        self.train(good, FakeReporterFit())

        bad = self.new_experiment()
        with mock.patch.object(
            automl, "fit_tabular", side_effect=automl.UserFacingError("Algo concreto")
        ):
            dataset_training.run_experiment_training(bad)

        self.assertEqual(self.get(models.Experiment, bad).status, "failed")
        project = self.get(models.ProjectContext, self.project_id)
        self.assertEqual(project.status, ProjectStatus.READY)
        self.assertEqual(project.active_experiment_id, good)

    def test_cancelled_run_removes_its_files(self):
        experiment_id = self.new_experiment()
        self.train(experiment_id, FakeReporterFit(cancel=True))

        experiment = self.get(models.Experiment, experiment_id)
        self.assertEqual(experiment.status, "cancelled")
        self.assertIsNone(experiment.model_path)
        folder = (
            Path(self.tmp.name)
            / "user_models"
            / f"project_{self.project_id}"
            / f"experiment_{experiment_id}"
        )
        self.assertFalse(folder.exists())
        project = self.get(models.ProjectContext, self.project_id)
        self.assertEqual(project.status, ProjectStatus.PENDING)

    def test_reporter_reads_cancel_flag_written_by_another_session(self):
        experiment_id = self.new_experiment()
        with self.Session() as training_db:
            experiment = training_db.get(models.Experiment, experiment_id)
            reporter = dataset_training._ExperimentReporter(training_db, experiment)
            self.assertFalse(reporter.should_cancel())

            with self.Session() as api_db:
                api_db.get(models.Experiment, experiment_id).cancel_requested = True
                api_db.commit()

            reporter.model_finished(["LightGBM"])  # a commit must not undo it
            self.assertTrue(reporter.should_cancel())

    def test_interrupted_trainings_are_failed_on_startup(self):
        running = self.new_experiment()
        with self.Session() as db:
            db.get(models.Experiment, running).status = "training"
            db.commit()

        dataset_training.recover_interrupted_trainings()

        experiment = self.get(models.Experiment, running)
        self.assertEqual(experiment.status, "failed")
        self.assertEqual(
            experiment.error_message, dataset_training.INTERRUPTED_TRAINING_ERROR
        )


if __name__ == "__main__":
    unittest.main()
