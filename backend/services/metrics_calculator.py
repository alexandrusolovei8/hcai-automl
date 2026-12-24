import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    auc,
    confusion_matrix,
    mean_absolute_error,
    mean_absolute_percentage_error,
    mean_squared_error,
    r2_score,
    roc_curve,
)

from services.errors import UserFacingError

FEATURE_IMPORTANCE_SUBSAMPLE_SIZE = 1000
FEATURE_IMPORTANCE_SHUFFLE_SETS = 1
FEATURE_IMPORTANCE_TIME_LIMIT_SECONDS = 60
# Number of evenly spaced FPR values the stored ROC curve is resampled onto.
ROC_GRID_POINTS = 101


# Traductor que convierte valores de pandas y numpy a tipos compatibles con JSON.
def _to_jsonable(value):
    if value is pd.NA:
        return None
    if isinstance(value, dict):
        return {str(key): _to_jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_to_jsonable(item) for item in value]
    if isinstance(value, np.ndarray):
        return _to_jsonable(value.tolist())
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return None if not np.isfinite(value) else float(value)
    if isinstance(value, float):
        return None if not np.isfinite(value) else value
    if isinstance(value, np.generic):
        return _to_jsonable(value.item())
    if isinstance(value, pd.Timestamp):
        return value.isoformat()
    return value


def _write_json(path: Path, data: dict):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(_to_jsonable(data), f, allow_nan=False)


def _write_metrics(model_dir_str, metrics_dict):
    _write_json(Path(model_dir_str) / "metrics.json", metrics_dict)


# Método para limpiar valores reales y predichos, eliminando pares no finitos y no numéricos.
def _finite_pairs(y_true, y_pred):
    aligned = pd.DataFrame({"actual": y_true, "predicted": y_pred}).dropna()

    numeric_aligned = aligned.apply(pd.to_numeric, errors="coerce").dropna()
    numeric_aligned = numeric_aligned[
        np.isfinite(numeric_aligned["actual"])
        & np.isfinite(numeric_aligned["predicted"])
    ]

    if numeric_aligned.empty:
        raise UserFacingError(
            "La columna objetivo del conjunto de test no tiene valores numéricos "
            "válidos para calcular métricas. Revisa que no esté vacía."
        )

    return numeric_aligned["actual"], numeric_aligned["predicted"]


def _safe_mape(y_true, y_pred):
    y_true_array = np.asarray(y_true, dtype=float)
    y_pred_array = np.asarray(y_pred, dtype=float)

    # Me quedo con las posiciones donde los valores reales no son cero para evitar división por cero.
    non_zero_mask = y_true_array != 0
    if not non_zero_mask.any():
        return None

    return float(
        mean_absolute_percentage_error(
            y_true_array[non_zero_mask],
            y_pred_array[non_zero_mask],
        )
    )


def _resample_roc_curve(fpr, tpr, grid_points: int = ROC_GRID_POINTS) -> dict:
    """Resample a ROC curve onto a fixed FPR grid without losing its shape.

    Taking every n-th point (the old ``fpr[::step]``) could drop the vertical
    segment at FPR = 0 and the final (1, 1) point. Instead TPR is interpolated on
    ``grid_points`` evenly spaced FPR values from 0 to 1. ``np.interp`` returns the
    highest TPR when several points share an FPR, so an extra (0, 0) point is
    prepended to keep the curve starting at the origin and rising vertically.
    A fixed grid also lets curves from different models be overlaid later.
    """
    fpr_grid = np.linspace(0.0, 1.0, grid_points)
    tpr_grid = np.interp(fpr_grid, fpr, tpr)
    tpr_grid[-1] = 1.0

    return {
        "fpr": [0.0] + fpr_grid.tolist(),
        "tpr": [0.0] + tpr_grid.tolist(),
    }


def _evaluation_info(evaluation: dict | None, rows: int) -> dict:
    """Which data the metrics were computed on, shown to the user next to them.

    ``evaluation`` comes from training and says where the test set came from
    (``source``: holdout, test_file, openml or last_steps) plus its size relative
    to the training data; ``rows`` is how many rows the metrics actually used.
    """
    return {**(evaluation or {}), "split": "test", "rows": int(rows)}


def calculate_and_store_timeseries_metrics(
    predictor, test_data, model_dir_str, evaluation: dict | None = None
):
    prediction_length = predictor.prediction_length

    past_data = test_data.slice_by_timestep(None, -prediction_length)
    forecasts = predictor.predict(past_data)

    true_future = test_data.slice_by_timestep(-prediction_length, None).to_data_frame()

    true_df = true_future.reset_index()
    pred_df = forecasts.to_data_frame().reset_index()

    if "mean" in pred_df.columns:
        pred_df = pred_df.rename(columns={"mean": "predicted"})

    if not {"item_id", "timestamp", "target"}.issubset(true_df.columns):
        raise ValueError(
            "Formato inesperado de los datos reales para métricas de series temporales."
        )

    if not {"item_id", "timestamp", "predicted"}.issubset(pred_df.columns):
        raise ValueError(
            "Formato inesperado de las predicciones para métricas de series temporales."
        )

    true_df["timestamp"] = pd.to_datetime(true_df["timestamp"], errors="coerce")
    pred_df["timestamp"] = pd.to_datetime(pred_df["timestamp"], errors="coerce")

    aligned = pd.merge(
        true_df[["item_id", "timestamp", "target"]],
        pred_df[["item_id", "timestamp", "predicted"]],
        on=["item_id", "timestamp"],
        how="inner",
    )

    aligned["target"] = pd.to_numeric(aligned["target"], errors="coerce")
    aligned["predicted"] = pd.to_numeric(aligned["predicted"], errors="coerce")

    aligned = aligned.dropna(subset=["target", "predicted"])
    aligned = aligned[
        np.isfinite(aligned["target"]) & np.isfinite(aligned["predicted"])
    ]

    if aligned.empty:
        raise UserFacingError(
            "No se pudieron comparar las predicciones con los valores reales de la "
            "serie. Revisa que las fechas del conjunto de test sean regulares."
        )

    y_true = aligned["target"].to_numpy()
    y_pred = aligned["predicted"].to_numpy()

    sample_size = min(len(aligned), 200)
    sample_df = aligned.tail(sample_size)

    metrics_dict = {
        "mae": float(mean_absolute_error(y_true, y_pred)),
        "mape": _safe_mape(y_true, y_pred),
        "rmse": float(np.sqrt(mean_squared_error(y_true, y_pred))),
        "evaluation": _evaluation_info(
            {
                "source": "last_steps",
                "prediction_length": prediction_length,
                **(evaluation or {}),
            },
            len(aligned),
        ),
        "time_series_data": {
            "time": sample_df["timestamp"].astype(str).tolist(),
            "actual": sample_df["target"].tolist(),
            "predicted": sample_df["predicted"].tolist(),
        },
    }

    _write_metrics(model_dir_str, metrics_dict)


def calculate_and_store_tabular_metrics(
    predictor,
    test_data,
    target_col,
    problem_type,
    model_dir_str,
    evaluation: dict | None = None,
):
    if target_col not in test_data.columns:
        raise UserFacingError(
            f"El conjunto de test no contiene la columna objetivo '{target_col}'. "
            "Sube un archivo de test con las mismas columnas que el de entrenamiento."
        )

    y_true = test_data[target_col]
    features = test_data.drop(columns=[target_col])
    y_pred = predictor.predict(features)

    metrics_dict = {"evaluation": _evaluation_info(evaluation, len(y_true))}

    if problem_type in ["binary", "multiclass"]:
        class_names = list(predictor.class_labels)

        metrics_dict["accuracy"] = float(accuracy_score(y_true, y_pred))
        metrics_dict["confusion_matrix"] = confusion_matrix(
            y_true, y_pred, labels=class_names
        ).tolist()
        metrics_dict["class_names"] = class_names

        if problem_type == "binary":
            try:
                pos_label = class_names[1]
                y_pred_proba = predictor.predict_proba(features)[pos_label]

                fpr, tpr, _ = roc_curve(
                    y_true,
                    y_pred_proba,
                    pos_label=pos_label,
                )

                if not (np.isfinite(fpr).all() and np.isfinite(tpr).all()):
                    raise ValueError("La curva ROC contiene valores no finitos.")

                metrics_dict["roc_auc"] = float(auc(fpr, tpr))
                metrics_dict["roc_curve"] = _resample_roc_curve(fpr, tpr)

            except Exception as e:
                print(f"Aviso: No se pudo generar curva ROC: {e}")

    elif problem_type == "regression":
        y_true_clean, y_pred_clean = _finite_pairs(y_true, y_pred)
        metrics_dict["evaluation"] = _evaluation_info(evaluation, len(y_true_clean))

        metrics_dict["rmse"] = float(
            np.sqrt(mean_squared_error(y_true_clean, y_pred_clean))
        )
        metrics_dict["r2"] = float(r2_score(y_true_clean, y_pred_clean))

        sample_size = min(len(y_true_clean), 200)

        metrics_dict["scatter_data"] = {
            "actual": y_true_clean.iloc[:sample_size].tolist(),
            "predicted": y_pred_clean.iloc[:sample_size].tolist(),
        }

        errors = (y_true_clean - y_pred_clean).tolist()
        metrics_dict["error_histogram"] = errors[:sample_size]

    _write_metrics(model_dir_str, metrics_dict)


def calculate_and_store_importance(predictor, test_data, model_dir_str):
    fi_path = Path(model_dir_str) / "feature_importance.json"

    try:
        fi_df = predictor.feature_importance(
            test_data,
            subsample_size=FEATURE_IMPORTANCE_SUBSAMPLE_SIZE,
            num_shuffle_sets=FEATURE_IMPORTANCE_SHUFFLE_SETS,
            time_limit=FEATURE_IMPORTANCE_TIME_LIMIT_SECONDS,
        )
        fi_dict = fi_df["importance"].to_dict()
        _write_json(fi_path, fi_dict)

    except Exception as e:
        print(f"Aviso: No se pudo calcular feature importance: {e}")
        _write_json(fi_path, {})
