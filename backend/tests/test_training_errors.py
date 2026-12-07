"""When training fails the experiment (and the project, while it has no working
model) stores a message the user can act on. Unexpected errors never leak
internal details."""

import os
import sys
import unittest
from pathlib import Path
from unittest import mock

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

import pandas as pd  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from db import models  # noqa: E402
from db.database import Base  # noqa: E402
from schemas import ProjectStatus  # noqa: E402
from services import dataset_training  # noqa: E402
from services.errors import UserFacingError  # noqa: E402


class TrainingErrorTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=engine)
        self.Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
        patcher = mock.patch.object(dataset_training, "SessionLocal", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)

        with self.Session() as db:
            project = models.ProjectContext(
                name="p",
                scope="s",
                criticality="low",
                file_path="unused.csv",
                status=ProjectStatus.PENDING,
                error_message="old message from a previous run",
            )
            db.add(project)
            db.flush()
            experiment = models.Experiment(
                project_id=project.id, status="pending", config={}
            )
            db.add(experiment)
            db.commit()
            self.project_id = project.id
            self.experiment_id = experiment.id

    def project(self):
        with self.Session() as db:
            return db.get(models.ProjectContext, self.project_id)

    def experiment(self):
        with self.Session() as db:
            return db.get(models.Experiment, self.experiment_id)

    def run_training(self):
        dataset_training.run_experiment_training(self.experiment_id)

    def test_user_facing_error_is_stored(self):
        # No target column was marked in the data dictionary.
        self.run_training()

        project = self.project()
        self.assertEqual(project.status, ProjectStatus.FAILED)
        self.assertTrue(project.error_message.startswith("No has elegido la columna"))
        experiment = self.experiment()
        self.assertEqual(experiment.status, "failed")
        self.assertEqual(experiment.error_message, project.error_message)
        self.assertIsNotNone(experiment.finished_at)

    def test_unexpected_error_gets_generic_message(self):
        with mock.patch.object(
            dataset_training,
            "_get_target_column",
            side_effect=RuntimeError("C:\\secret\\path.csv exploded"),
        ):
            self.run_training()

        project = self.project()
        self.assertEqual(project.status, ProjectStatus.FAILED)
        self.assertEqual(project.error_message, dataset_training.GENERIC_TRAINING_ERROR)
        self.assertNotIn("secret", project.error_message)

    def test_out_of_memory_has_its_own_message(self):
        with mock.patch.object(
            dataset_training, "_get_target_column", side_effect=MemoryError()
        ):
            self.run_training()

        self.assertEqual(
            self.experiment().error_message, dataset_training.MEMORY_TRAINING_ERROR
        )

    def test_invalid_dates_explain_what_to_do(self):
        df = pd.DataFrame({"fecha": ["no", "es", "fecha"], "ventas": [1, 2, 3]})
        with self.assertRaises(UserFacingError) as ctx:
            dataset_training._build_timeseries_dataframe(df, "ventas", "fecha", None)
        self.assertIn("no contiene fechas válidas", str(ctx.exception))

    def test_unsupported_format_is_user_facing(self):
        with self.assertRaises(UserFacingError):
            dataset_training.load_dataframe_by_type("data.parquet")


if __name__ == "__main__":
    unittest.main()
