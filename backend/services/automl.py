"""AutoGluon training for one experiment, independent of the database.

``dataset_training`` (the app) and ``benchmarks/run_benchmark.py`` both train
through ``fit_tabular`` and ``fit_time_series``, so the benchmark measures the
code users run. Each fit writes into ``save_path``:

- the AutoGluon predictor,
- ``metrics.json`` (computed on the test set),
- ``leaderboard.json`` (every model trained, scored on the test set),
- ``config.json`` (the exact configuration, seed and data sizes).

Progress and cancellation go through a ``ProgressReporter``; the app's reporter
writes them to the experiment row so the UI can poll them.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd
from autogluon.core.callbacks import AbstractCallback
from autogluon.core.utils import infer_problem_type
from autogluon.tabular import TabularPredictor
from autogluon.timeseries import TimeSeriesDataFrame, TimeSeriesPredictor
from sklearn.model_selection import train_test_split

from schemas.training import (
    DEFAULT_SEED,
    MAX_PREDICTION_LENGTH,
    TrainingConfig,
)
from services.errors import UserFacingError
from services.fairness import snapshot_groups
from services.input_checks import write_feature_ranges
from services.metrics_calculator import (
    _to_jsonable,
    calculate_and_store_importance,
    calculate_and_store_tabular_metrics,
    calculate_and_store_timeseries_metrics,
)

__all__ = [
    "DEFAULT_SEED",
    "EVAL_METRICS",
    "MAIN_METRIC",
    "FitResult",
    "ProgressReporter",
    "TrainingCancelled",
    "TrainingConfig",
    "fit_tabular",
    "fit_time_series",
    "resolve_problem_type",
    "split_tabular",
    "stratification_labels",
    "validate_eval_metric",
]

logger = logging.getLogger(__name__)

TABULAR_TIME_LIMIT = 120
TIME_SERIES_TIME_LIMIT = 200
TIME_SERIES_EVAL_METRIC = "RMSE"
MIN_SERIES_LENGTH = 8
# TimeSeriesPredictor has no "good_quality" preset.
TIME_SERIES_PRESETS = ("medium_quality", "high_quality", "best_quality")
TRAIN_SAMPLE_SIZE = 100

# Metrics the user can optimise, per problem type (AutoGluon names).
EVAL_METRICS: dict[str, list[str]] = {
    "binary": [
        "accuracy",
        "balanced_accuracy",
        "roc_auc",
        "f1",
        "precision",
        "recall",
        "log_loss",
        "mcc",
    ],
    "multiclass": [
        "accuracy",
        "balanced_accuracy",
        "f1_macro",
        "f1_weighted",
        "log_loss",
        "mcc",
    ],
    "regression": [
        "root_mean_squared_error",
        "mean_absolute_error",
        "median_absolute_error",
        "mean_absolute_percentage_error",
        "r2",
    ],
    "time_series": ["RMSE", "MAE", "MAPE", "SMAPE", "MASE", "WQL"],
}

# Main metric per problem type (keys of metrics.json) and whether higher is better.
MAIN_METRIC = {
    "binary": ("roc_auc", True),
    "multiclass": ("accuracy", True),
    "regression": ("rmse", False),
    "time_series": ("rmse", False),
}

PROBLEM_TYPE_NAMES = {
    "binary": "clasificación binaria",
    "multiclass": "clasificación multiclase",
    "regression": "regresión",
    "time_series": "series temporales",
}

STAGE_PREPROCESSING = "preprocessing"
STAGE_FITTING = "fitting"
STAGE_ENSEMBLING = "ensembling"
STAGE_METRICS = "metrics"


class TrainingCancelled(Exception):
    """The user cancelled the experiment while it was training."""


class ProgressReporter:
    """Receives training progress. The default ignores it and never cancels."""

    def stage(self, name: str) -> None:
        pass

    def models_planned(self, total: int | None) -> None:
        pass

    def model_started(self, model_name: str) -> None:
        pass

    def model_finished(self, model_names: list[str]) -> None:
        pass

    def should_cancel(self) -> bool:
        return False


@dataclass
class FitResult:
    predictor: object
    problem_type: str
    metrics: dict
    leaderboard: list[dict] = field(default_factory=list)
    best_model: str | None = None
    models_trained: int = 0


def validate_eval_metric(problem_type: str, eval_metric: str | None) -> None:
    if eval_metric is None:
        return
    allowed = EVAL_METRICS.get(problem_type, [])
    if eval_metric not in allowed:
        name = PROBLEM_TYPE_NAMES.get(problem_type, problem_type)
        raise UserFacingError(
            f"La métrica '{eval_metric}' no sirve para {name}. "
            f"Elige una de: {', '.join(allowed)}."
        )


# A class needs at least this many rows for AutoGluon to learn it (its default
# ``label_count_threshold``; rarer classes are dropped before training).
MIN_CLASS_ROWS = 10


def resolve_problem_type(target: pd.Series, requested: str | None = None) -> str:
    """AutoGluon problem type for the user's choice and the target's values.

    The form only offers "classification" or "regression", so classification
    becomes binary or multiclass from the number of classes. ``None`` lets
    AutoGluon infer it. A choice the target cannot satisfy is an error for the
    user, never a silent switch to another problem type.
    """
    values = target.dropna()
    if requested not in ("classification", "binary", "multiclass", "regression"):
        return infer_problem_type(target, silent=True)

    if values.nunique() < 2:
        raise UserFacingError(
            f"La columna objetivo '{target.name}' tiene siempre el mismo valor, así "
            "que no hay nada que predecir. Elige otra columna objetivo."
        )

    numeric = pd.api.types.is_numeric_dtype(values) and not pd.api.types.is_bool_dtype(
        values
    )
    if requested == "regression":
        if not numeric:
            raise UserFacingError(
                f"Has elegido regresión, pero la columna objetivo '{target.name}' no "
                "es numérica. Elige clasificación o revisa el formato de los números "
                "(por ejemplo, usa punto y no coma para los decimales)."
            )
        return "regression"

    if numeric and infer_problem_type(target, silent=True) == "regression":
        learnable = int((values.value_counts() >= MIN_CLASS_ROWS).sum())
        if learnable < 2:
            raise UserFacingError(
                f"Has elegido clasificación, pero la columna objetivo '{target.name}' "
                f"tiene {values.nunique()} valores numéricos distintos y casi ninguno "
                "se repite. Crea el proyecto con el tipo de problema regresión."
            )
    return "binary" if values.nunique() == 2 else "multiclass"


def stratification_labels(
    df: pd.DataFrame,
    config: TrainingConfig,
    label: str | None,
    problem_type: str | None = None,
) -> pd.Series | None:
    """Classes to stratify the holdout split by, or None when it cannot be done:
    not a classification, a class with a single row, or fewer rows than classes
    in one of the two parts."""
    if label is None or label not in df.columns:
        return None
    if resolve_problem_type(df[label], problem_type) not in ("binary", "multiclass"):
        return None
    # Rows without a target are their own stratum; text avoids mixed-type sorting.
    target = df[label]
    classes = target.astype(object).where(target.notna(), "").astype(str)
    counts = classes.value_counts()
    test_rows = int(np.ceil(len(df) * config.test_size))
    if counts.min() < 2 or min(test_rows, len(df) - test_rows) < len(counts):
        return None
    return classes


def split_tabular(
    df: pd.DataFrame,
    config: TrainingConfig,
    label: str | None = None,
    problem_type: str | None = None,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Holdout split. The seed makes it the same split on every run.

    For classification both parts keep the class proportions of the dataset, so
    a minority class cannot be missing from the test set by bad luck.
    """
    return train_test_split(
        df,
        test_size=config.test_size,
        random_state=config.seed,
        stratify=stratification_labels(df, config, label, problem_type),
    )


class _ProgressCallback(AbstractCallback):
    """Reports each model AutoGluon fits and stops the fit when cancelled."""

    def __init__(self, reporter: ProgressReporter, excluded: list[str]):
        super().__init__()
        self._reporter = reporter
        self._excluded = set(excluded)
        self.cancelled = False

    def __getstate__(self):
        # AutoGluon pickles the trainer (and its callbacks) when it saves the
        # predictor; the reporter holds a database session, so it stays out.
        state = self.__dict__.copy()
        state["_reporter"] = ProgressReporter()
        return state

    def before_trainer_fit(self, trainer, **kwargs):
        self._reporter.models_planned(
            _planned_models(kwargs.get("hyperparameters"), self._excluded)
        )

    def _before_model_fit(
        self, trainer, model, time_limit=None, stack_name="core", level=1
    ):
        if self._reporter.should_cancel():
            self.cancelled = True
            return True, False
        if stack_name == "aux1" or model.name.startswith("WeightedEnsemble"):
            self._reporter.stage(STAGE_ENSEMBLING)
        self._reporter.model_started(model.name)
        return False, False

    def _after_model_fit(self, trainer, model_names, stack_name="core", level=1):
        self._reporter.model_finished(list(model_names))
        if self._reporter.should_cancel():
            self.cancelled = True
            return True
        return False


def _planned_models(hyperparameters, excluded: set[str]) -> int | None:
    """Rough count of models AutoGluon will fit (first stack level + ensemble)."""
    if not isinstance(hyperparameters, dict) or not hyperparameters:
        return None
    level = hyperparameters.get("default", next(iter(hyperparameters.values())))
    if not isinstance(level, dict):
        level = hyperparameters
    total = 0
    for family, configs in level.items():
        if not isinstance(family, str) or family in excluded:
            continue
        total += len(configs) if isinstance(configs, list) else 1
    return total + 1 if total else None


def _leaderboard(predictor, test_data) -> list[dict]:
    try:
        board = predictor.leaderboard(test_data, silent=True)
    except Exception:
        logger.exception("Could not build the leaderboard on the test set")
        board = predictor.leaderboard(silent=True)
    keep = [
        column
        for column in [
            "model",
            "score_test",
            "score_val",
            "eval_metric",
            "fit_time",
            "pred_time_test",
            "stack_level",
        ]
        if column in board.columns
    ]
    return _to_jsonable(board[keep].to_dict(orient="records"))


def _write_json(path: Path, data) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(_to_jsonable(data), f, indent=2, ensure_ascii=False)


def _read_metrics(save_path: Path) -> dict:
    with open(save_path / "metrics.json", encoding="utf-8") as f:
        return json.load(f)


def _drop_excluded_columns(
    df: pd.DataFrame, config: TrainingConfig, label: str
) -> pd.DataFrame:
    columns = [c for c in config.excluded_columns if c in df.columns and c != label]
    return df.drop(columns=columns) if columns else df


def _store_input_and_group_checks(
    predictor, train_data, full_train, full_test, label: str, path: Path
) -> None:
    """Ranges seen at training (out-of-range warnings when predicting) and test
    predictions per group (group analysis). Neither may fail a finished training."""
    try:
        write_feature_ranges(train_data, label, path)
    except Exception:
        logger.exception("Could not store the feature ranges")
    try:
        features = [c for c in train_data.columns if c != label]
        y_pred = predictor.predict(full_test[features])
        snapshot_groups(full_train, full_test, label, y_pred, path)
    except Exception:
        logger.exception("Could not store the test predictions per group")


def _fit_or_cancel(fit, callback: _ProgressCallback | None, reporter):
    try:
        predictor = fit()
    except Exception:
        if callback and callback.cancelled:
            raise TrainingCancelled() from None
        raise
    if (callback and callback.cancelled) or reporter.should_cancel():
        raise TrainingCancelled()
    return predictor


def fit_tabular(
    train_data: pd.DataFrame,
    test_data: pd.DataFrame,
    label: str,
    config: TrainingConfig,
    save_path: str,
    *,
    problem_type: str | None = None,
    evaluation: dict | None = None,
    reporter: ProgressReporter | None = None,
    compute_importance: bool = False,
) -> FitResult:
    """Train on tabular data. ``problem_type`` is the user's choice
    ("classification", "regression", or AutoGluon's names); None infers it."""
    reporter = reporter or ProgressReporter()
    path = Path(save_path)
    path.mkdir(parents=True, exist_ok=True)

    reporter.stage(STAGE_PREPROCESSING)
    # Group analysis also looks at excluded columns (see services/fairness.py).
    full_train, full_test = train_data, test_data
    train_data = _drop_excluded_columns(train_data, config, label)
    test_data = _drop_excluded_columns(test_data, config, label)
    if label not in train_data.columns:
        raise UserFacingError(
            f"La columna objetivo '{label}' no existe en el dataset. "
            "Comprueba que subiste el archivo correcto."
        )
    if len(train_data.columns) < 2:
        raise UserFacingError(
            "No queda ninguna columna para predecir: has excluido todas. "
            "Deja al menos una columna además de la objetivo."
        )

    problem_type = resolve_problem_type(train_data[label], problem_type)
    validate_eval_metric(problem_type, config.eval_metric)

    sample = train_data.sample(
        n=min(TRAIN_SAMPLE_SIZE, len(train_data)), random_state=config.seed
    )
    sample.to_csv(path / "train_sample.csv", index=False)

    if reporter.should_cancel():
        raise TrainingCancelled()

    reporter.stage(STAGE_FITTING)
    callback = _ProgressCallback(reporter, config.excluded_model_types)
    fit_kwargs = {
        "train_data": train_data,
        "time_limit": config.time_limit or TABULAR_TIME_LIMIT,
        "presets": config.presets,
        "callbacks": [callback],
    }
    if config.excluded_model_types:
        fit_kwargs["excluded_model_types"] = list(config.excluded_model_types)

    predictor = _fit_or_cancel(
        lambda: TabularPredictor(
            label=label,
            problem_type=problem_type,
            path=str(path),
            eval_metric=config.eval_metric,
            verbosity=1,
        ).fit(**fit_kwargs),
        callback,
        reporter,
    )

    reporter.stage(STAGE_METRICS)
    calculate_and_store_tabular_metrics(
        predictor,
        test_data,
        label,
        predictor.problem_type,
        str(path),
        evaluation=evaluation,
    )
    if compute_importance:
        calculate_and_store_importance(predictor, test_data, str(path))
    _store_input_and_group_checks(
        predictor, train_data, full_train, full_test, label, path
    )

    leaderboard = _leaderboard(predictor, test_data)
    _write_json(path / "leaderboard.json", leaderboard)
    _write_json(
        path / "config.json",
        {
            "config": config.model_dump(),
            "problem_type": predictor.problem_type,
            "label": label,
            "eval_metric": str(predictor.eval_metric),
            "train_rows": len(train_data),
            "test_rows": len(test_data),
            "features": [c for c in train_data.columns if c != label],
        },
    )
    return FitResult(
        predictor=predictor,
        problem_type=predictor.problem_type,
        metrics=_read_metrics(path),
        leaderboard=leaderboard,
        best_model=predictor.model_best,
        models_trained=len(predictor.model_names()),
    )


def default_prediction_length(ts_data: TimeSeriesDataFrame) -> int:
    lengths = ts_data.to_data_frame().groupby(level=0).size()
    shortest = int(lengths.min()) if len(lengths) else 0
    if shortest < MIN_SERIES_LENGTH:
        raise UserFacingError(
            f"Cada serie necesita al menos {MIN_SERIES_LENGTH} fechas para entrenar y "
            "evaluar. Usa series más largas o quita las más cortas."
        )
    return max(1, min(MAX_PREDICTION_LENGTH, shortest // 5))


def _check_prediction_length(ts_data: TimeSeriesDataFrame, length: int) -> None:
    lengths = ts_data.to_data_frame().groupby(level=0).size()
    shortest = int(lengths.min()) if len(lengths) else 0
    # Train and test both need history: the test window cannot eat the series.
    if length * 2 >= shortest:
        raise UserFacingError(
            f"El horizonte de predicción ({length}) es demasiado largo para tus series: "
            f"la más corta tiene {shortest} fechas. Usa como máximo {max(1, shortest // 2 - 1)}."
        )


def fit_time_series(
    data: pd.DataFrame | TimeSeriesDataFrame,
    config: TrainingConfig,
    save_path: str,
    *,
    test_data: TimeSeriesDataFrame | None = None,
    evaluation: dict | None = None,
    reporter: ProgressReporter | None = None,
) -> FitResult:
    """``data`` has columns item_id, timestamp and target (or is a TimeSeriesDataFrame)."""
    reporter = reporter or ProgressReporter()
    path = Path(save_path)
    path.mkdir(parents=True, exist_ok=True)

    reporter.stage(STAGE_PREPROCESSING)
    ts_data = (
        data
        if isinstance(data, TimeSeriesDataFrame)
        else TimeSeriesDataFrame.from_data_frame(data)
    )
    validate_eval_metric("time_series", config.eval_metric)
    if config.presets not in TIME_SERIES_PRESETS:
        raise UserFacingError(
            "Para series temporales la calidad puede ser media, alta o máxima. "
            "Elige una de esas opciones."
        )
    prediction_length = config.prediction_length or default_prediction_length(ts_data)
    _check_prediction_length(ts_data, prediction_length)

    if test_data is None:
        train_data, test_data = ts_data.train_test_split(
            prediction_length=prediction_length
        )
    else:
        train_data = ts_data

    sample = train_data.to_data_frame().reset_index().tail(TRAIN_SAMPLE_SIZE)
    sample.to_csv(path / "train_sample.csv", index=False)

    if reporter.should_cancel():
        raise TrainingCancelled()

    # TimeSeriesPredictor has no callbacks: a cancel stops it after this stage.
    reporter.stage(STAGE_FITTING)
    fit_kwargs = {
        "train_data": train_data,
        "time_limit": config.time_limit or TIME_SERIES_TIME_LIMIT,
        "presets": config.presets,
        "random_seed": config.seed,
    }
    predictor = _fit_or_cancel(
        lambda: TimeSeriesPredictor(
            target="target",
            prediction_length=prediction_length,
            path=str(path),
            eval_metric=config.eval_metric or TIME_SERIES_EVAL_METRIC,
            verbosity=1,
        ).fit(**fit_kwargs),
        None,
        reporter,
    )

    reporter.stage(STAGE_METRICS)
    calculate_and_store_timeseries_metrics(
        predictor, test_data, str(path), evaluation=evaluation
    )
    _write_json(path / "feature_importance.json", {})

    leaderboard = _leaderboard(predictor, test_data)
    _write_json(path / "leaderboard.json", leaderboard)
    _write_json(
        path / "config.json",
        {
            "config": config.model_dump(),
            "problem_type": "time_series",
            "label": "target",
            "eval_metric": str(predictor.eval_metric),
            "prediction_length": prediction_length,
            "train_rows": len(train_data),
            "series": int(train_data.num_items),
        },
    )
    return FitResult(
        predictor=predictor,
        problem_type="time_series",
        metrics=_read_metrics(path),
        leaderboard=leaderboard,
        best_model=predictor.model_best,
        models_trained=len(predictor.model_names()),
    )
