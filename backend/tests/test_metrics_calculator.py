import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from services.metrics_calculator import (  # noqa: E402
    ROC_GRID_POINTS,
    calculate_and_store_tabular_metrics,
    calculate_and_store_timeseries_metrics,
)


class BinaryPredictor:
    class_labels = ["no", "yes"]

    def predict(self, features):
        assert "target" not in features.columns
        return pd.Series(["no", "yes", "yes", "no"], index=features.index)

    def predict_proba(self, features):
        assert "target" not in features.columns
        return pd.DataFrame(
            {
                "no": [0.9, 0.2, 0.4, 0.8],
                "yes": [0.1, 0.8, 0.6, 0.2],
            },
            index=features.index,
        )


class ManyRowsBinaryPredictor:
    """Separates the classes perfectly and has enough distinct scores to force
    the ROC curve to be resampled."""

    class_labels = ["no", "yes"]

    def __init__(self, scores):
        self.scores = scores

    def predict(self, features):
        return pd.Series(
            np.where(self.scores >= 0.5, "yes", "no"), index=features.index
        )

    def predict_proba(self, features):
        return pd.DataFrame(
            {"no": 1 - self.scores, "yes": self.scores}, index=features.index
        )


class RegressionPredictor:
    def predict(self, features):
        assert "target" not in features.columns
        return pd.Series([1.0, 2.5, np.inf, 4.0], index=features.index)


class FakeTimeSeriesData:
    def __init__(self, df):
        self.df = df

    def slice_by_timestep(self, start, end):
        sliced = self.df.groupby(level="item_id", group_keys=False).apply(
            lambda group: group.iloc[start:end]
        )
        return FakeTimeSeriesData(sliced)

    def to_data_frame(self):
        return self.df


class FakeForecast:
    def __init__(self, df):
        self.df = df

    def to_data_frame(self):
        return self.df


class TimeSeriesPredictor:
    prediction_length = 3

    def __init__(self, forecast_values):
        self.forecast_values = forecast_values

    def predict(self, past_data):
        future_index = pd.MultiIndex.from_arrays(
            [
                ["series_0", "series_0", "series_0"],
                pd.to_datetime(["2026-01-03", "2026-01-04", "2026-01-05"]),
            ],
            names=["item_id", "timestamp"],
        )
        return FakeForecast(
            pd.DataFrame({"mean": self.forecast_values}, index=future_index)
        )


def build_timeseries_data(actual_values):
    index = pd.MultiIndex.from_arrays(
        [
            ["series_0"] * 5,
            pd.to_datetime(
                [
                    "2026-01-01",
                    "2026-01-02",
                    "2026-01-03",
                    "2026-01-04",
                    "2026-01-05",
                ]
            ),
        ],
        names=["item_id", "timestamp"],
    )
    return FakeTimeSeriesData(pd.DataFrame({"target": actual_values}, index=index))


class MetricsCalculatorTests(unittest.TestCase):
    def read_metrics(self, metrics_dir):
        return json.loads((metrics_dir / "metrics.json").read_text())

    def test_binary_metrics_use_class_label_order_and_valid_roc(self):
        test_data = pd.DataFrame(
            {
                "feature": [10, 20, 30, 40],
                "target": ["no", "yes", "no", "no"],
            }
        )

        with tempfile.TemporaryDirectory() as tmp_dir:
            metrics_dir = Path(tmp_dir)
            calculate_and_store_tabular_metrics(
                BinaryPredictor(),
                test_data,
                target_col="target",
                problem_type="binary",
                model_dir_str=metrics_dir,
            )

            metrics = self.read_metrics(metrics_dir)

        self.assertAlmostEqual(metrics["accuracy"], 0.75)
        self.assertEqual(metrics["class_names"], ["no", "yes"])
        self.assertEqual(metrics["confusion_matrix"], [[2, 1], [0, 1]])
        self.assertAlmostEqual(metrics["roc_auc"], 1.0)
        self.assertEqual(metrics["roc_curve"]["fpr"][0], 0.0)
        self.assertEqual(metrics["roc_curve"]["tpr"][0], 0.0)

    def test_roc_curve_keeps_vertical_start_and_ends_at_one_one(self):
        # 300 negatives scored below 0.5 and 300 positives above: AUC = 1, so the
        # curve must go straight up from (0, 0) to (0, 1) and then to (1, 1).
        rng = np.random.default_rng(0)
        neg = rng.uniform(0.0, 0.49, 300)
        pos = rng.uniform(0.51, 1.0, 300)
        scores = np.concatenate([neg, pos])
        targets = ["no"] * 300 + ["yes"] * 300
        test_data = pd.DataFrame({"feature": np.arange(600), "target": targets})

        with tempfile.TemporaryDirectory() as tmp_dir:
            metrics_dir = Path(tmp_dir)
            calculate_and_store_tabular_metrics(
                ManyRowsBinaryPredictor(scores),
                test_data,
                target_col="target",
                problem_type="binary",
                model_dir_str=metrics_dir,
            )
            metrics = self.read_metrics(metrics_dir)

        fpr = metrics["roc_curve"]["fpr"]
        tpr = metrics["roc_curve"]["tpr"]
        self.assertAlmostEqual(metrics["roc_auc"], 1.0)
        self.assertEqual(len(fpr), len(tpr))
        self.assertEqual(len(fpr), ROC_GRID_POINTS + 1)
        self.assertEqual((fpr[0], tpr[0]), (0.0, 0.0))
        # Vertical segment at FPR = 0 is preserved.
        self.assertEqual((fpr[1], tpr[1]), (0.0, 1.0))
        self.assertEqual((fpr[-1], tpr[-1]), (1.0, 1.0))
        self.assertTrue(all(b >= a for a, b in zip(fpr, fpr[1:])))
        self.assertTrue(all(b >= a for a, b in zip(tpr, tpr[1:])))

    def test_metrics_say_which_set_and_how_many_rows(self):
        test_data = pd.DataFrame(
            {"feature": [10, 20, 30, 40], "target": ["no", "yes", "no", "no"]}
        )
        evaluation = {"source": "holdout", "train_rows": 16, "test_fraction": 0.2}

        with tempfile.TemporaryDirectory() as tmp_dir:
            metrics_dir = Path(tmp_dir)
            calculate_and_store_tabular_metrics(
                BinaryPredictor(),
                test_data,
                target_col="target",
                problem_type="binary",
                model_dir_str=metrics_dir,
                evaluation=evaluation,
            )
            metrics = self.read_metrics(metrics_dir)

        self.assertEqual(
            metrics["evaluation"],
            {
                "source": "holdout",
                "train_rows": 16,
                "test_fraction": 0.2,
                "split": "test",
                "rows": 4,
            },
        )

    def test_regression_rows_count_only_rows_used(self):
        test_data = pd.DataFrame(
            {"feature": [10, 20, 30, 40], "target": [1.0, 2.0, 3.0, np.nan]}
        )
        with tempfile.TemporaryDirectory() as tmp_dir:
            metrics_dir = Path(tmp_dir)
            calculate_and_store_tabular_metrics(
                RegressionPredictor(),
                test_data,
                target_col="target",
                problem_type="regression",
                model_dir_str=metrics_dir,
                evaluation={"source": "test_file", "train_rows": 50},
            )
            metrics = self.read_metrics(metrics_dir)

        # Row 3 has an infinite prediction and row 4 a missing target.
        self.assertEqual(metrics["evaluation"]["rows"], 2)
        self.assertEqual(metrics["evaluation"]["source"], "test_file")

    def test_regression_metrics_ignore_invalid_pairs_and_write_valid_json(self):
        test_data = pd.DataFrame(
            {
                "feature": [10, 20, 30, 40],
                "target": [1.0, 2.0, 3.0, np.nan],
            }
        )

        with tempfile.TemporaryDirectory() as tmp_dir:
            metrics_dir = Path(tmp_dir)
            calculate_and_store_tabular_metrics(
                RegressionPredictor(),
                test_data,
                target_col="target",
                problem_type="regression",
                model_dir_str=metrics_dir,
            )

            metrics = self.read_metrics(metrics_dir)

        self.assertAlmostEqual(metrics["rmse"], 0.3535533905932738)
        self.assertAlmostEqual(metrics["r2"], 0.5)
        self.assertEqual(
            metrics["scatter_data"],
            {
                "actual": [1.0, 2.0],
                "predicted": [1.0, 2.5],
            },
        )
        self.assertEqual(metrics["error_histogram"], [0.0, -0.5])

    def test_time_series_mape_ignores_zero_actual_values(self):
        test_data = build_timeseries_data([10.0, 20.0, 0.0, 2.0, 4.0])

        with tempfile.TemporaryDirectory() as tmp_dir:
            metrics_dir = Path(tmp_dir)
            calculate_and_store_timeseries_metrics(
                TimeSeriesPredictor([1.0, 2.0, 4.0]),
                test_data,
                model_dir_str=metrics_dir,
            )

            metrics = self.read_metrics(metrics_dir)

        self.assertAlmostEqual(metrics["mae"], 1 / 3)
        self.assertEqual(
            metrics["evaluation"],
            {
                "source": "last_steps",
                "prediction_length": 3,
                "split": "test",
                "rows": 3,
            },
        )
        self.assertAlmostEqual(metrics["mape"], 0.0)
        self.assertAlmostEqual(metrics["rmse"], 0.5773502691896257)
        self.assertEqual(
            metrics["time_series_data"]["time"],
            ["2026-01-03", "2026-01-04", "2026-01-05"],
        )
        self.assertEqual(metrics["time_series_data"]["actual"], [0.0, 2.0, 4.0])
        self.assertEqual(metrics["time_series_data"]["predicted"], [1.0, 2.0, 4.0])

    def test_time_series_mape_is_null_when_all_actual_values_are_zero(self):
        test_data = build_timeseries_data([10.0, 20.0, 0.0, 0.0, 0.0])

        with tempfile.TemporaryDirectory() as tmp_dir:
            metrics_dir = Path(tmp_dir)
            calculate_and_store_timeseries_metrics(
                TimeSeriesPredictor([1.0, 2.0, 4.0]),
                test_data,
                model_dir_str=metrics_dir,
            )

            metrics = self.read_metrics(metrics_dir)

        self.assertIsNone(metrics["mape"])


if __name__ == "__main__":
    unittest.main()
