import json
import threading
import time
from collections import OrderedDict
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import shap
from autogluon.tabular import TabularPredictor

from db.models import ProjectContext

# Explanations already computed, so going back to a case in the What-If
# simulator is instant, and how long the last one took per model.
MAX_CACHED_EXPLANATIONS = 256
_explanations: OrderedDict[tuple[str, str], dict[str, Any]] = OrderedDict()
_measured_seconds: dict[str, float] = {}
_row_seconds: dict[str, float] = {}
_lock = threading.Lock()


def _row_key(model_path: str, row_df: pd.DataFrame) -> tuple[str, str]:
    row = row_df.iloc[0].to_dict()
    return model_path, json.dumps(row, sort_keys=True, default=str)


def forget_explanations(model_path: str) -> None:
    with _lock:
        for key in [k for k in _explanations if k[0] == model_path]:
            del _explanations[key]
        _measured_seconds.pop(model_path, None)
        _row_seconds.pop(model_path, None)


def _load_shap_background(project: ProjectContext, predictor: TabularPredictor):
    sample_path = Path(project.model_path) / "train_sample.csv"
    background_df = pd.read_csv(sample_path)

    if predictor.label in background_df.columns:
        background_df = background_df.drop(columns=[predictor.label])

    return shap.sample(background_df, 50)


def _build_shap_input(
    row_data: dict[str, Any], background_sample: pd.DataFrame
) -> pd.DataFrame:
    return pd.DataFrame([{k: row_data.get(k) for k in background_sample.columns}])


def _get_explained_class(
    predictor: TabularPredictor,
    row_df: pd.DataFrame,
) -> tuple[Any | None, int | None]:
    if predictor.problem_type not in ["binary", "multiclass"]:
        return None, None

    predicted_class = predictor.predict(row_df).iloc[0]
    class_labels = list(predictor.class_labels)
    return predicted_class, class_labels.index(predicted_class)


def _build_shap_predict_fn(
    predictor: TabularPredictor,
    background_sample: pd.DataFrame,
    class_index: int | None,
):
    # KernelExplainer mixes rows in an object array; give numbers their type back.
    numeric = [
        column
        for column in background_sample.columns
        if pd.api.types.is_numeric_dtype(background_sample[column])
        and not pd.api.types.is_bool_dtype(background_sample[column])
    ]

    def predict_fn(x):
        temp_df = pd.DataFrame(x, columns=background_sample.columns)
        if numeric:
            temp_df[numeric] = temp_df[numeric].apply(pd.to_numeric, errors="coerce")

        if predictor.problem_type in ["binary", "multiclass"]:
            return predictor.predict_proba(temp_df).iloc[:, class_index].values
        return predictor.predict(temp_df).values

    return predict_fn


def _normalize_shap_values(shap_values, class_index: int | None):
    if isinstance(shap_values, list):
        return shap_values[class_index or 0]
    if isinstance(shap_values, np.ndarray) and shap_values.ndim == 3:
        return shap_values[:, :, class_index or 0]
    return shap_values


def _format_shap_explanations(
    row_df: pd.DataFrame, shap_values
) -> list[dict[str, Any]]:
    feature_names = row_df.columns.tolist()
    shap_contributions = shap_values[0].tolist()
    original_values = row_df.iloc[0].tolist()

    explanations = []
    for feat, val, shap_val in zip(feature_names, original_values, shap_contributions):
        clean_value = val.item() if hasattr(val, "item") else val
        explanations.append(
            {
                "feature": feat,
                "original_value": clean_value,
                "contribution": float(shap_val),
            }
        )

    explanations.sort(key=lambda x: abs(x["contribution"]), reverse=True)
    return explanations


def _select_shap_base_value(
    expected_value,
    problem_type: str,
    class_index: int | None,
):
    if isinstance(expected_value, (list, np.ndarray)):
        if isinstance(expected_value, np.ndarray) and expected_value.ndim == 0:
            return expected_value.item()
        return expected_value[class_index or 0]
    return expected_value


def explain_tabular_prediction(
    project: ProjectContext,
    predictor: TabularPredictor,
    row_data: dict[str, Any],
) -> dict[str, Any]:
    background_sample = _load_shap_background(project, predictor)
    row_df = _build_shap_input(row_data, background_sample)
    key = _row_key(str(project.model_path), row_df)
    with _lock:
        if key in _explanations:
            _explanations.move_to_end(key)
            return _explanations[key]

    started = time.perf_counter()
    explained_class, class_index = _get_explained_class(predictor, row_df)

    explainer = shap.KernelExplainer(
        _build_shap_predict_fn(predictor, background_sample, class_index),
        background_sample,
    )
    shap_values = _normalize_shap_values(
        explainer.shap_values(row_df, silent=True), class_index
    )
    b_value = _select_shap_base_value(
        explainer.expected_value, predictor.problem_type, class_index
    )

    result = {
        "base_value": float(b_value),
        "explained_class": str(explained_class)
        if explained_class is not None
        else None,
        "explanations": _format_shap_explanations(row_df, shap_values),
    }
    with _lock:
        _measured_seconds[key[0]] = time.perf_counter() - started
        _explanations[key] = result
        while len(_explanations) > MAX_CACHED_EXPLANATIONS:
            _explanations.popitem(last=False)
    return result


# ---------------------------------------------------------------------------
# Cost estimate, shown before the user asks for an explanation.
# KernelExplainer evaluates the model on about (2 × features + 2048) perturbed
# rows for each of the SHAP_BACKGROUND background rows, so its cost is that
# many single-row predictions.
# ---------------------------------------------------------------------------

SHAP_BACKGROUND = 50
SLOW_SHAP_SECONDS = 20
TIMING_ROWS = 1000


def estimate_shap_seconds(n_features: int, seconds_per_row: float) -> float:
    evaluations = (2 * n_features + 2048) * SHAP_BACKGROUND
    return evaluations * seconds_per_row


def _read_json(path: Path):
    if not path.is_file():
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def time_model(model_dir: str, predictor: TabularPredictor) -> float | None:
    """Seconds per row of the loaded model, timed on a batch like SHAP's (once per
    model). The leaderboard's time also counts reading the model from disk, which
    makes an explanation look up to 60 times slower than it is."""
    with _lock:
        known = _row_seconds.get(str(model_dir))
    if known is not None:
        return known
    sample = pd.read_csv(Path(model_dir) / "train_sample.csv")
    sample = sample.drop(columns=[predictor.label], errors="ignore")
    if sample.empty:
        return None
    batch = pd.concat([sample] * -(-TIMING_ROWS // len(sample)), ignore_index=True)
    batch = batch.head(TIMING_ROWS)
    predictor.predict(batch.head(1))  # the first call also warms the model up
    started = time.perf_counter()
    predictor.predict(batch)
    seconds = (time.perf_counter() - started) / len(batch)
    with _lock:
        _row_seconds[str(model_dir)] = seconds
    return seconds


def shap_cost(model_dir: str, row_seconds: float | None = None) -> dict:
    """Estimated time of one SHAP explanation with the stored model, and why it
    may be slow. Best source first: the last explanation of this model, then
    ``row_seconds`` (see ``time_model``), then the leaderboard's prediction time.
    None of them (older runs without timings): ``estimated_seconds`` None."""
    folder = Path(model_dir)
    config = _read_json(folder / "config.json") or {}
    leaderboard = _read_json(folder / "leaderboard.json") or []
    features = config.get("features") or []
    test_rows = config.get("test_rows")
    # AutoGluon answers with the model of best validation score; the stored
    # leaderboard may be sorted by test score, so pick that row explicitly.
    scored = [row for row in leaderboard if row.get("score_val") is not None]
    best = (
        max(scored, key=lambda row: row["score_val"])
        if scored
        else (leaderboard[0] if leaderboard else {})
    )
    pred_time = best.get("pred_time_test")
    reasons = []
    estimate = None
    if row_seconds is None and pred_time and test_rows:
        row_seconds = pred_time / test_rows
    if row_seconds:
        estimate = round(estimate_shap_seconds(len(features), row_seconds), 1)
    with _lock:
        measured = _measured_seconds.get(str(model_dir))
    if measured is not None:
        estimate = round(measured, 1)
    if str(best.get("model", "")).startswith("WeightedEnsemble"):
        reasons.append(
            "el modelo es una combinación de varios modelos, y SHAP tiene que "
            "consultarlos todos miles de veces"
        )
    if len(features) > 30:
        reasons.append(f"el modelo usa {len(features)} columnas")
    slow = estimate is not None and estimate >= SLOW_SHAP_SECONDS
    return {
        "estimated_seconds": estimate,
        "slow": slow,
        "reasons": reasons if slow else [],
    }
