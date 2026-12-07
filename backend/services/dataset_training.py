import json
import logging
import os
from pathlib import Path

import pandas as pd
from autogluon.tabular import TabularPredictor
from autogluon.timeseries import TimeSeriesDataFrame, TimeSeriesPredictor
from sklearn.model_selection import train_test_split

from db.database import SessionLocal
from db.models import DataDictionary, ProjectContext, ProjectStatus
from .dataset_loader import load_dataframe_by_type, load_from_openml
from .metrics_calculator import (
    calculate_and_store_importance,
    calculate_and_store_tabular_metrics,
    calculate_and_store_timeseries_metrics,
)

# Logger para mostrar errores
logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent.parent
MIN_SERIES_LENGTH = 8
MAX_PREDICTION_LENGTH = 24
TRAIN_SAMPLE_SIZE = 100
TABULAR_TIME_LIMIT = 120
TIME_SERIES_TIME_LIMIT = 200


def _build_timeseries_dataframe(
    df: pd.DataFrame,
    target_col: str,
    time_col: str,
    id_cols: list[str] | None,
) -> TimeSeriesDataFrame:
    ts_df = df.copy()
    ts_df[time_col] = pd.to_datetime(ts_df[time_col], errors="coerce")

    # Eliminamos nulos
    subset_to_drop = [time_col]
    if target_col:
        subset_to_drop.append(target_col)
    ts_df = ts_df.dropna(subset=subset_to_drop)

    if id_cols:
        _validate_id_columns(ts_df, id_cols)
        ts_df["item_id"] = ts_df[id_cols].astype(str).agg("||".join, axis=1)
    else:
        _validate_single_series_timestamps(ts_df, time_col)
        ts_df["item_id"] = "series_0"

    rename_dict = {time_col: "timestamp"}
    if target_col:
        rename_dict[target_col] = "target"
    ts_df = ts_df.rename(columns=rename_dict)

    required_columns = ["item_id", "timestamp"]
    if target_col:
        required_columns.append("target")

    ts_df = ts_df[required_columns].sort_values(by=["item_id", "timestamp"])
    return TimeSeriesDataFrame.from_data_frame(ts_df)


def _validate_id_columns(df: pd.DataFrame, id_cols: list[str]) -> None:
    missing_cols = [column for column in id_cols if column not in df.columns]
    if missing_cols:
        raise ValueError(f"Las columnas ID no existen en el dataset: {missing_cols}")

    if df[id_cols].isnull().any().any():
        raise ValueError(
            "Las columnas identificadoras contienen valores vacios."
            "Rellena o elige otras columnas ID."
        )


def _validate_single_series_timestamps(df: pd.DataFrame, time_col: str) -> None:
    if df[time_col].duplicated().any():
        raise ValueError(
            "Sin columna ID no se pueden separar multiples series con timestamps "
            "repetidos. Selecciona al menos una columna identificadora."
        )


def _get_project(db, project_id: int) -> ProjectContext | None:
    return db.query(ProjectContext).filter(ProjectContext.id == project_id).first()


def _set_project_status(db, project: ProjectContext, status: ProjectStatus) -> None:
    project.status = status
    db.commit()


def _get_target_column(db, project_id: int) -> str:
    target_entry = (
        db.query(DataDictionary)
        .filter(
            DataDictionary.project_id == project_id,
            DataDictionary.is_target.is_(True),
        )
        .first()
    )
    if not target_entry:
        raise ValueError("No se ha seleccionado columna objetivo para el proyecto.")

    return target_entry.column_name


def _validate_target_column_exists(df: pd.DataFrame, target_col: str) -> None:
    if target_col not in df.columns:
        raise ValueError(
            f"La columna objetivo '{target_col}' no existe en el dataset."
        )


def _get_project_save_path(project_id: int) -> str:
    save_path = BASE_DIR / "user_models" / f"project_{project_id}"
    os.makedirs(save_path, exist_ok=True)
    return str(save_path)


def _load_openml_tabular_data(project: ProjectContext, target_col: str):
    X_train, y_train, X_test, y_test, openml_label = load_from_openml(
        project.openml_task_id
    )

    if target_col and target_col != openml_label:
        raise ValueError(
            "La columna objetivo seleccionada no coincide con la de OpenML."
        )

    train_data = pd.concat([X_train, y_train], axis=1)
    test_data = pd.concat([X_test, y_test], axis=1)
    return train_data, test_data, openml_label


def _load_file_tabular_data(project: ProjectContext):
    train_data = load_dataframe_by_type(project.file_path)
    if project.test_file_path:
        test_data = load_dataframe_by_type(project.test_file_path)
        return train_data, test_data

    return train_test_split(train_data, test_size=0.2, random_state=42)


def _get_time_series_columns(db, project_id: int) -> tuple[str, list[str] | None]:
    time_entry = (
        db.query(DataDictionary)
        .filter(
            DataDictionary.project_id == project_id,
            DataDictionary.is_time_column.is_(True),
        )
        .first()
    )
    if not time_entry:
        raise ValueError(
            "Para entrenar series temporales debes marcar una columna temporal."
        )

    id_entries = (
        db.query(DataDictionary)
        .filter(
            DataDictionary.project_id == project_id,
            DataDictionary.is_id_column.is_(True),
        )
        .all()
    )
    id_cols = [entry.column_name for entry in id_entries] if id_entries else None
    return time_entry.column_name, id_cols


def _calculate_prediction_length(ts_data: TimeSeriesDataFrame) -> int:
    # Agrupamos por item_id y contamos el número de registros por serie
    series_lengths = ts_data.to_data_frame().groupby(level=0).size()
    min_series_length = int(series_lengths.min()) if len(series_lengths) else 0
    if min_series_length < MIN_SERIES_LENGTH:
        raise ValueError(
            "Cada serie debe tener al menos 8 registros para entrenar y validar."
        )

    # Calculamos la longitud de predicción como un quinto de la longitud mínima de las series, limitada a un máximo de 24
    return max(1, min(MAX_PREDICTION_LENGTH, min_series_length // 5))


def _split_time_series_data(
    project: ProjectContext,
    ts_data: TimeSeriesDataFrame,
    target_col: str,
    time_col: str,
    id_cols: list[str] | None,
    prediction_length: int,
) -> tuple[TimeSeriesDataFrame, TimeSeriesDataFrame]:
    if not project.test_file_path:
        return ts_data.train_test_split(prediction_length=prediction_length)

    test_df = load_dataframe_by_type(project.test_file_path)
    test_data = _build_timeseries_dataframe(test_df, target_col, time_col, id_cols)
    return ts_data, test_data


# Tomamos una muestra al azar
def _save_tabular_train_sample(train_data: pd.DataFrame, save_path: str) -> None:
    sample_size = min(TRAIN_SAMPLE_SIZE, len(train_data))
    train_sample = train_data.sample(n=sample_size, random_state=42)
    train_sample.to_csv(Path(save_path) / "train_sample.csv", index=False)


# Tomamos las últimas filas de cada serie
def _save_timeseries_train_sample(
    train_data: TimeSeriesDataFrame, save_path: str
) -> None:
    train_sample_df = train_data.to_data_frame().reset_index().tail(TRAIN_SAMPLE_SIZE)
    train_sample_df.to_csv(Path(save_path) / "train_sample.csv", index=False)


def _write_empty_feature_importance(save_path: str) -> None:
    with open(Path(save_path) / "feature_importance.json", "w") as f:
        json.dump({}, f)


def _train_tabular_project(
    project: ProjectContext,
    target_col: str,
    save_path: str,
) -> None:
    if project.openml_task_id:
        train_data, test_data, target_col = _load_openml_tabular_data(
            project, target_col
        )
    else:
        train_data, test_data = _load_file_tabular_data(project)
        _validate_target_column_exists(train_data, target_col)

    _save_tabular_train_sample(train_data, save_path)

    predictor = TabularPredictor(label=target_col, path=save_path).fit(
        train_data=train_data,
        time_limit=TABULAR_TIME_LIMIT,
        presets="medium_quality",
    )

    project.problem_type = predictor.problem_type
    calculate_and_store_tabular_metrics(
        predictor, test_data, target_col, predictor.problem_type, save_path
    )
    calculate_and_store_importance(predictor, test_data, save_path)


def _train_time_series_project(
    db,
    project: ProjectContext,
    target_col: str,
    save_path: str,
) -> None:
    if project.openml_task_id:
        raise ValueError("OpenML no soporta series temporales en este flujo.")

    source_df = load_dataframe_by_type(project.file_path)
    _validate_target_column_exists(source_df, target_col)
    time_col, id_cols = _get_time_series_columns(db, project.id)
    ts_data = _build_timeseries_dataframe(source_df, target_col, time_col, id_cols)
    prediction_length = _calculate_prediction_length(ts_data)
    train_data, test_data = _split_time_series_data(
        project, ts_data, target_col, time_col, id_cols, prediction_length
    )

    _save_timeseries_train_sample(train_data, save_path)

    predictor = TimeSeriesPredictor(
        target="target",
        prediction_length=prediction_length,
        path=save_path,
        eval_metric="RMSE",
    ).fit(
        train_data=train_data,
        time_limit=TIME_SERIES_TIME_LIMIT,
        presets="medium_quality",
    )

    project.problem_type = "time_series"
    calculate_and_store_timeseries_metrics(predictor, test_data, save_path)
    _write_empty_feature_importance(save_path)


def _mark_training_finished(db, project: ProjectContext, save_path: str) -> None:
    project.status = ProjectStatus.READY
    project.model_path = save_path
    db.commit()


def _mark_training_failed(db, project: ProjectContext | None) -> None:
    if project:
        db.rollback()
        project.status = ProjectStatus.FAILED
        db.commit()


def run_autogluon_training(project_id: int) -> None:
    db = SessionLocal()
    project = None
    try:
        project = _get_project(db, project_id)
        if not project:
            logger.error(
                f"Proyecto {project_id} no encontrado. Abortando entrenamiento."
            )
            return

        _set_project_status(db, project, ProjectStatus.TRAINING)
        target_col = _get_target_column(db, project_id)
        save_path = _get_project_save_path(project_id)
        requested_problem_type = project.problem_type

        if requested_problem_type == "time_series":
            _train_time_series_project(db, project, target_col, save_path)
        else:
            _train_tabular_project(project, target_col, save_path)

        _mark_training_finished(db, project, save_path)

    except Exception as e:
        logger.exception("Error entrenando proyecto %s: %s", project_id, e)
        _mark_training_failed(db, project)
    finally:
        db.close()
