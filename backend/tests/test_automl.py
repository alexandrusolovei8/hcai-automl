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
from unittest import mock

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

    def test_problem_type_follows_the_users_choice(self):
        ratings = pd.Series([1, 2, 3, 4, 5] * 20, name="nota")
        self.assertEqual(
            automl.resolve_problem_type(ratings, "regression"), "regression"
        )
        self.assertEqual(
            automl.resolve_problem_type(ratings, "classification"), "multiclass"
        )
        flag = pd.Series(["sí", "no"] * 20, name="impago")
        self.assertEqual(automl.resolve_problem_type(flag, "classification"), "binary")
        # No choice stored (OpenML, old projects): inferred as before.
        self.assertEqual(automl.resolve_problem_type(flag, None), "binary")

    def test_impossible_problem_type_is_explained(self):
        text = pd.Series(["a", "b", "c"] * 10, name="tipo")
        with self.assertRaises(UserFacingError) as ctx:
            automl.resolve_problem_type(text, "regression")
        self.assertIn("no es numérica", str(ctx.exception))

        prices = pd.Series([i * 1.37 for i in range(200)], name="precio")
        with self.assertRaises(UserFacingError) as ctx:
            automl.resolve_problem_type(prices, "classification")
        self.assertIn("regresión", str(ctx.exception))

        constant = pd.Series([1] * 30, name="fijo")
        with self.assertRaises(UserFacingError):
            automl.resolve_problem_type(constant, "classification")

    def test_predictor_receives_the_chosen_problem_type(self):
        df = pd.DataFrame({"x": range(100), "y": [1, 2, 3, 4, 5] * 20})

        class Stop(Exception):
            pass

        for chosen, expected in (
            ("regression", "regression"),
            ("classification", "multiclass"),
        ):
            with (
                self.subTest(chosen=chosen),
                tempfile.TemporaryDirectory() as tmp,
                mock.patch.object(
                    automl, "TabularPredictor", side_effect=Stop
                ) as predictor,
            ):
                with self.assertRaises(Stop):
                    automl.fit_tabular(
                        df, df, "y", TrainingConfig(), tmp, problem_type=chosen
                    )
                self.assertEqual(predictor.call_args.kwargs["problem_type"], expected)

    def test_classification_split_keeps_class_proportions(self):
        df = pd.DataFrame({"x": range(200), "y": ["raro"] * 10 + ["normal"] * 190})
        for seed in range(5):
            train, test = automl.split_tabular(
                df, TrainingConfig(seed=seed), "y", "classification"
            )
            self.assertEqual((test["y"] == "raro").sum(), 2)
            self.assertEqual((train["y"] == "raro").sum(), 8)

    def test_split_falls_back_when_it_cannot_stratify(self):
        config = TrainingConfig(seed=3)
        single = pd.DataFrame(
            {"x": range(50), "y": ["único"] + ["a", "b"] * 24 + ["a"]}
        )
        many = pd.DataFrame({"x": range(40), "y": [f"c{i // 2}" for i in range(40)]})
        price = pd.DataFrame({"x": range(50), "y": [i * 1.5 for i in range(50)]})
        for df, chosen in (
            (single, "classification"),  # a class with one row
            (many, "classification"),  # more classes than test rows
            (price, "regression"),
        ):
            with self.subTest(chosen=chosen, classes=df["y"].nunique()):
                self.assertIsNone(automl.stratification_labels(df, config, "y", chosen))
                train, test = automl.split_tabular(df, config, "y", chosen)
                _, plain = automl.split_tabular(df, config)
                self.assertEqual(len(train) + len(test), len(df))
                self.assertEqual(list(test.index), list(plain.index))

    def test_rows_without_target_do_not_break_the_split(self):
        df = pd.DataFrame({"x": range(60), "y": [1.0, 0.0] * 28 + [None] * 4})
        train, test = automl.split_tabular(df, TrainingConfig(), "y", "classification")
        self.assertEqual(len(train) + len(test), 60)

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
