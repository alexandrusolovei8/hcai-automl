"""SHAP cost estimate shown before explaining a prediction."""

import json
import os

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

from services.shap_service import (  # noqa: E402
    SHAP_BACKGROUND,
    estimate_shap_seconds,
    shap_cost,
    time_model,
)


def write_model(folder, model, pred_time, test_rows, n_features):
    (folder / "leaderboard.json").write_text(
        json.dumps([{"model": model, "pred_time_test": pred_time}])
    )
    (folder / "config.json").write_text(
        json.dumps(
            {"test_rows": test_rows, "features": [f"f{i}" for i in range(n_features)]}
        )
    )


def test_estimate_counts_kernel_shap_evaluations():
    # 10 features: (20 + 2048) × 50 background rows, at 1 ms per row.
    assert estimate_shap_seconds(10, 0.001) == (20 + 2048) * SHAP_BACKGROUND * 0.001


def test_fast_single_model_is_not_flagged(tmp_path):
    write_model(tmp_path, "LightGBM", pred_time=0.01, test_rows=1000, n_features=8)
    cost = shap_cost(str(tmp_path))
    assert cost["slow"] is False and cost["reasons"] == []
    assert 0 < cost["estimated_seconds"] < 20


def test_slow_ensemble_with_many_columns_says_why(tmp_path):
    write_model(
        tmp_path, "WeightedEnsemble_L2", pred_time=2.0, test_rows=1000, n_features=40
    )
    cost = shap_cost(str(tmp_path))
    assert cost["slow"] is True
    assert cost["estimated_seconds"] > 60
    assert len(cost["reasons"]) == 2
    assert "40 columnas" in cost["reasons"][1]


def test_uses_the_model_with_best_validation_score(tmp_path):
    (tmp_path / "leaderboard.json").write_text(
        json.dumps(
            [
                {
                    "model": "KNN",
                    "score_test": 0.9,
                    "score_val": 0.7,
                    "pred_time_test": 0.01,
                },
                {
                    "model": "WeightedEnsemble_L2",
                    "score_test": 0.8,
                    "score_val": 0.9,
                    "pred_time_test": 5.0,
                },
            ]
        )
    )
    (tmp_path / "config.json").write_text(
        json.dumps({"test_rows": 1000, "features": ["a"]})
    )
    assert shap_cost(str(tmp_path))["slow"] is True


def test_runs_without_timings_have_no_estimate(tmp_path):
    cost = shap_cost(str(tmp_path))
    assert cost == {"estimated_seconds": None, "slow": False, "reasons": []}


def test_timing_of_the_loaded_model_beats_the_leaderboard(tmp_path):
    write_model(
        tmp_path, "WeightedEnsemble_L2", pred_time=2.0, test_rows=100, n_features=10
    )
    assert shap_cost(str(tmp_path))["slow"] is True
    cost = shap_cost(str(tmp_path), row_seconds=0.00001)
    assert cost["slow"] is False and cost["estimated_seconds"] == 1.0


def test_model_is_timed_once_on_a_batch_without_the_target(tmp_path):
    (tmp_path / "train_sample.csv").write_text("x,y\n1,0\n2,1\n")
    batches = []

    class Predictor:
        label = "y"

        def predict(self, df):
            assert list(df.columns) == ["x"]
            batches.append(len(df))

    assert time_model(str(tmp_path), Predictor()) > 0
    time_model(str(tmp_path), Predictor())
    assert batches == [1, 1000]
