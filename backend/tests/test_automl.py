"""Training core (services/automl.py).

The fast tests check the pieces around AutoGluon. The slow ones train real
models on a small bundled dataset (``pytest -m slow``, about a minute).
"""

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

import pandas as pd  # noqa: E402

from services import automl  # noqa: E402
from services.automl import TrainingConfig  # noqa: E402
from services.errors import UserFacingError  # noqa: E402


class RecordingReporter(automl.ProgressReporter):
    def __init__(self, cancel_after=None):
        self.events = []
        self.finished = 0
        self.cancel_after = cancel_after

    def stage(self, name):
        self.events.append(("stage", name))

    def models_planned(self, total):
        self.events.append(("planned", total))

    def model_started(self, model_name):
        self.events.append(("model", model_name))

    def model_finished(self, model_names):
        self.finished += len(model_names)

    def should_cancel(self):
        return self.cancel_after is not None and self.finished >= self.cancel_after


class FakeModel:
    def __init__(self, name):
        self.name = name


class AutomlUnitTests(unittest.TestCase):
    def test_planned_models_counts_configs_and_ensemble(self):
        hyperparameters = {
            "default": {
                "GBM": [{}, {"extra_trees": True}, "GBMLarge"],
                "CAT": {},
                "NN_TORCH": {},
            }
        }
        self.assertEqual(automl._planned_models(hyperparameters, set()), 6)
        self.assertEqual(automl._planned_models(hyperparameters, {"NN_TORCH"}), 5)
        self.assertIsNone(automl._planned_models("default", set()))

    def test_eval_metric_must_fit_problem_type(self):
        automl.validate_eval_metric("binary", "roc_auc")
        automl.validate_eval_metric("regression", None)
        with self.assertRaises(UserFacingError) as ctx:
            automl.validate_eval_metric("multiclass", "roc_auc")
        self.assertIn("clasificación multiclase", str(ctx.exception))

    def test_callback_reports_models_and_stops_when_cancelled(self):
        reporter = RecordingReporter(cancel_after=1)
        callback = automl._ProgressCallback(reporter, excluded=[])

        self.assertEqual(
            callback._before_model_fit(None, FakeModel("LightGBM")), (False, False)
        )
        self.assertTrue(callback._after_model_fit(None, ["LightGBM"]))
        self.assertEqual(
            callback._before_model_fit(None, FakeModel("CatBoost")), (True, False)
        )
        self.assertTrue(callback.cancelled)
        self.assertIn(("model", "LightGBM"), reporter.events)

    def test_callback_can_be_pickled_without_its_reporter(self):
        # AutoGluon pickles callbacks with the trainer; the app's reporter holds
        # a database session, which cannot be pickled.
        import pickle
        import threading

        reporter = RecordingReporter()
        reporter.lock = threading.Lock()  # unpicklable, like a Session
        callback = automl._ProgressCallback(reporter, excluded=[])
        restored = pickle.loads(pickle.dumps(callback))
        self.assertIsInstance(restored._reporter, automl.ProgressReporter)
        self.assertIs(callback._reporter, reporter)

    def test_ensemble_is_reported_as_its_own_stage(self):
        reporter = RecordingReporter()
        callback = automl._ProgressCallback(reporter, excluded=[])
        callback._before_model_fit(
            None, FakeModel("WeightedEnsemble_L2"), stack_name="aux1", level=2
        )
        self.assertIn(("stage", automl.STAGE_ENSEMBLING), reporter.events)

    def test_split_depends_only_on_seed_and_size(self):
        df = pd.DataFrame({"x": range(100), "y": [0, 1] * 50})
        a_train, a_test = automl.split_tabular(df, TrainingConfig(seed=1))
        b_train, b_test = automl.split_tabular(df, TrainingConfig(seed=1))
        _, c_test = automl.split_tabular(df, TrainingConfig(seed=2))
        _, d_test = automl.split_tabular(df, TrainingConfig(seed=1, test_size=0.3))
        self.assertEqual(list(a_test.index), list(b_test.index))
        self.assertNotEqual(list(a_test.index), list(c_test.index))
        self.assertEqual((len(a_test), len(d_test)), (20, 30))

    def test_excluding_every_feature_is_refused(self):
        df = pd.DataFrame({"x": range(20), "y": [0, 1] * 10})
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(UserFacingError):
                automl.fit_tabular(
                    df, df, "y", TrainingConfig(excluded_columns=["x"]), tmp
                )

    def test_prediction_length_must_leave_history(self):
        rows = [
            {
                "item_id": "a",
                "timestamp": pd.Timestamp("2024-01-01") + pd.Timedelta(days=i),
                "target": float(i),
            }
            for i in range(20)
        ]
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(UserFacingError) as ctx:
                automl.fit_time_series(
                    pd.DataFrame(rows), TrainingConfig(prediction_length=12), tmp
                )
        self.assertIn("demasiado largo", str(ctx.exception))


def breast_cancer():
    from sklearn.datasets import load_breast_cancer

    df = load_breast_cancer(as_frame=True).frame
    df["target"] = df["target"].map({0: "maligno", 1: "benigno"})
    return df


@pytest.mark.slow
class AutomlRealTrainingTests(unittest.TestCase):
    """Real AutoGluon. Small data and time_limit=20 keep each fit short."""

    def fit(self, config, reporter=None):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        df = breast_cancer()
        train, test = automl.split_tabular(df, config)
        result = automl.fit_tabular(
            train, test, "target", config, tmp.name, reporter=reporter
        )
        return result, Path(tmp.name), list(test.index)

    def test_same_config_and_seed_reproduce_split_and_metric(self):
        config = TrainingConfig(
            time_limit=20, seed=11, excluded_model_types=["NN_TORCH", "FASTAI"]
        )
        first, _, first_test = self.fit(config)
        second, _, second_test = self.fit(config)

        self.assertEqual(first_test, second_test)
        self.assertAlmostEqual(
            first.metrics["roc_auc"], second.metrics["roc_auc"], delta=0.01
        )

    def test_files_and_config_are_saved(self):
        config = TrainingConfig(
            time_limit=20,
            eval_metric="f1",
            excluded_model_types=["NN_TORCH", "FASTAI", "CAT", "XGB"],
            excluded_columns=["mean radius"],
        )
        reporter = RecordingReporter()
        result, folder, _ = self.fit(config, reporter)

        saved = json.loads((folder / "config.json").read_text())
        self.assertEqual(saved["config"]["eval_metric"], "f1")
        self.assertEqual(saved["eval_metric"], "f1")
        self.assertNotIn("mean radius", saved["features"])
        leaderboard = json.loads((folder / "leaderboard.json").read_text())
        models = {row["model"] for row in leaderboard}
        self.assertIn(result.best_model, models)
        self.assertFalse(any(m.startswith(("CatBoost", "XGBoost")) for m in models))
        self.assertTrue(all("score_test" in row for row in leaderboard))
        self.assertIn(("stage", automl.STAGE_METRICS), reporter.events)
        self.assertGreater(reporter.finished, 0)

        # Prediction checks use only the features trained on; group analysis
        # keeps the excluded column, binned, with one prediction per test row.
        ranges = json.loads((folder / "feature_ranges.json").read_text())
        self.assertNotIn("mean radius", ranges)
        self.assertIn("mean texture", ranges)
        groups = pd.read_csv(folder / "test_groups.csv")
        self.assertIn("mean radius", groups.columns)
        self.assertEqual(groups["mean radius"].nunique(), 4)
        self.assertEqual(len(groups), saved["test_rows"])

    def test_cancel_stops_training_before_the_next_model(self):
        reporter = RecordingReporter(cancel_after=1)
        with self.assertRaises(automl.TrainingCancelled):
            self.fit(TrainingConfig(time_limit=60), reporter)
        self.assertEqual(reporter.finished, 1)


if __name__ == "__main__":
    unittest.main()
