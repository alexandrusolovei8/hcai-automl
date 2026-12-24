"""Runs one experiment in the background: loads the project's data, trains
through ``services.automl`` and records the outcome on the experiment and the
project. Progress and cancellation are stored on the experiment row."""

import logging
import shutil
import time
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
from autogluon.timeseries import TimeSeriesDataFrame

from db.database import SessionLocal
from db.models import DataDictionary, Experiment, ProjectContext, ProjectStatus
from schemas.enums import ExperimentStatus
from schemas.training import TrainingConfig
from services import automl
from services.errors import UserFacingError
from services.experiments import activate_experiment, main_metric_of
from services.memory_check import check_memory_for_training
from services.model_cache import forget_predictor

from .dataset_loader import load_dataframe_by_type, load_from_openml

# Logger para mostrar errores
logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent.parent
GENERIC_TRAINING_ERROR = (
    "El entrenamiento falló por un error inesperado. Revisa que el dataset tenga "
    "el formato correcto y vuelve a intentarlo; si se repite, prueba con menos "
    "columnas o filas."
)
MEMORY_TRAINING_ERROR = (
    "No hubo memoria suficiente para entrenar con este dataset. Prueba con menos "
    "filas o columnas."
)
INTERRUPTED_TRAINING_ERROR = (
    "El servidor se reinició mientras se entrenaba este experimento. La causa más "
    "habitual es que se quedó sin memoria: si el dataset es grande, da más memoria "
    "a Docker o entrena con menos filas, y vuelve a lanzarlo."
)


def _build_timeseries_dataframe(
    df: pd.DataFrame,
    target_col: str,
    time_col: str,
    id_cols: list[str] | None,
) -> TimeSeriesDataFrame:
    ts_df = df.copy()
    ts_df[time_col] = pd.to_datetime(ts_df[time_col], errors="coerce")
    if ts_df[time_col].isna().all():
        raise UserFacingError(
            f"La columna temporal '{time_col}' no contiene fechas válidas. "
            "Elige otra columna temporal o revisa el formato de las fechas."
        )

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
        raise UserFacingError(
            f"Las columnas ID {missing_cols} no existen en el dataset. "
            "Vuelve a configurar el proyecto y elige columnas que estén en el archivo."
        )

    if df[id_cols].isnull().any().any():
        raise UserFacingError(
            "Las columnas identificadoras contienen valores vacíos. "
            "Rellénalos o elige otras columnas ID."
        )


def _validate_single_series_timestamps(df: pd.DataFrame, time_col: str) -> None:
    if df[time_col].duplicated().any():
        raise UserFacingError(
            "Hay fechas repetidas y no has marcado ninguna columna ID, así que no se "
            "pueden separar las series. Marca la columna que identifica cada serie."
        )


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
        raise UserFacingError(
            "No has elegido la columna objetivo. Vuelve a configurar el proyecto y "
            "marca la columna que quieres predecir."
        )

    return target_entry.column_name


def _validate_target_column_exists(df: pd.DataFrame, target_col: str) -> None:
    if target_col not in df.columns:
        raise UserFacingError(
            f"La columna objetivo '{target_col}' no existe en el dataset. "
            "Comprueba que subiste el archivo correcto."
        )


def _validate_test_file_columns(
    train_df: pd.DataFrame,
    test_df: pd.DataFrame,
    target_col: str,
    config: TrainingConfig,
) -> None:
    """A separate test file must hold the target and every training column."""
    if target_col not in test_df.columns:
        raise UserFacingError(
            f"El archivo de test no tiene la columna objetivo '{target_col}', así "
            "que no se puede medir el modelo con él. Suele pasar con el test de "
            "una competición, que no trae las respuestas. Usa la opción "
            "'Un archivo' con tu archivo de entrenamiento o sube un test que "
            "incluya esa columna."
        )
    excluded = set(config.excluded_columns)
    missing = [
        c for c in train_df.columns if c not in test_df.columns and c not in excluded
    ]
    if missing:
        shown = ", ".join(f"'{c}'" for c in missing[:5])
        more = f" y {len(missing) - 5} más" if len(missing) > 5 else ""
        raise UserFacingError(
            f"Al archivo de test le faltan columnas del de entrenamiento: "
            f"{shown}{more}. Los dos archivos deben tener las mismas columnas."
        )


def project_models_dir(project_id: int) -> Path:
    return BASE_DIR / "user_models" / f"project_{project_id}"


def experiment_save_path(project_id: int, experiment_id: int) -> Path:
    return project_models_dir(project_id) / f"experiment_{experiment_id}"


def _tabular_evaluation(
    source: str,
    train_rows: int,
    test_size: float | None,
    stratified: bool | None = None,
) -> dict:
    evaluation = {
        "source": source,
        "train_rows": int(train_rows),
        "test_fraction": test_size,
    }
    # Two runs with the same seed but a different split method were graded on
    # different rows; the comparison screen needs to know.
    if stratified is not None:
        evaluation["stratified"] = stratified
    return evaluation


def _load_openml_tabular_data(project: ProjectContext, target_col: str):
    X_train, y_train, X_test, y_test, openml_label = load_from_openml(
        project.openml_task_id
    )

    if target_col and target_col != openml_label:
        raise UserFacingError(
            "La columna objetivo elegida no es la que define la tarea de OpenML. "
            "Marca como objetivo la columna que propone OpenML."
        )

    train_data = pd.concat([X_train, y_train], axis=1)
    test_data = pd.concat([X_test, y_test], axis=1)
    return train_data, test_data, openml_label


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
        raise UserFacingError(
            "Para entrenar series temporales debes marcar la columna con las fechas."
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


def _train_tabular(
    project: ProjectContext,
    target_col: str,
    config: TrainingConfig,
    save_path: Path,
    reporter: automl.ProgressReporter,
) -> automl.FitResult:
    if project.openml_task_id:
        train_data, test_data, target_col = _load_openml_tabular_data(
            project, target_col
        )
        evaluation = _tabular_evaluation("openml", len(train_data), None)
    else:
        train_data = load_dataframe_by_type(project.file_path)
        _validate_target_column_exists(train_data, target_col)
        if project.test_file_path:
            test_data = load_dataframe_by_type(project.test_file_path)
            _validate_test_file_columns(train_data, test_data, target_col, config)
            evaluation = _tabular_evaluation("test_file", len(train_data), None)
        else:
            stratified = (
                automl.stratification_labels(
                    train_data, config, target_col, project.problem_type
                )
                is not None
            )
            train_data, test_data = automl.split_tabular(
                train_data, config, target_col, project.problem_type
            )
            evaluation = _tabular_evaluation(
                "holdout", len(train_data), config.test_size, stratified
            )

    return automl.fit_tabular(
        train_data,
        test_data,
        target_col,
        config,
        str(save_path),
        problem_type=project.problem_type,
        evaluation=evaluation,
        reporter=reporter,
        compute_importance=True,
    )


def _train_time_series(
    db,
    project: ProjectContext,
    target_col: str,
    config: TrainingConfig,
    save_path: Path,
    reporter: automl.ProgressReporter,
) -> automl.FitResult:
    if project.openml_task_id:
        raise UserFacingError(
            "Las tareas de OpenML no se pueden entrenar como series temporales. "
            "Elige clasificación o regresión, o sube tu propio archivo."
        )

    source_df = load_dataframe_by_type(project.file_path)
    _validate_target_column_exists(source_df, target_col)
    time_col, id_cols = _get_time_series_columns(db, project.id)
    ts_data = _build_timeseries_dataframe(source_df, target_col, time_col, id_cols)

    test_data = None
    if project.test_file_path:
        test_df = load_dataframe_by_type(project.test_file_path)
        test_data = _build_timeseries_dataframe(test_df, target_col, time_col, id_cols)

    return automl.fit_time_series(
        ts_data,
        config,
        str(save_path),
        test_data=test_data,
        evaluation={"test_file": bool(project.test_file_path)},
        reporter=reporter,
    )


class _ExperimentReporter(automl.ProgressReporter):
    """Writes progress to the experiment row; reads the cancel flag from it."""

    def __init__(self, db, experiment: Experiment):
        self._db = db
        self._experiment = experiment

    def _save(self, **values) -> None:
        for key, value in values.items():
            setattr(self._experiment, key, value)
        self._db.commit()

    def stage(self, name: str) -> None:
        self._save(stage=name)

    def models_planned(self, total: int | None) -> None:
        self._save(models_total=total)

    def model_started(self, model_name: str) -> None:
        self._save(current_model=model_name)

    def model_finished(self, model_names: list[str]) -> None:
        self._save(models_done=(self._experiment.models_done or 0) + len(model_names))

    def should_cancel(self) -> bool:
        self._db.refresh(self._experiment, ["cancel_requested"])
        return bool(self._experiment.cancel_requested)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _finish(db, experiment: Experiment, status: ExperimentStatus, **values) -> None:
    experiment.status = status.value
    experiment.finished_at = _now()
    experiment.current_model = None
    for key, value in values.items():
        setattr(experiment, key, value)


def _mark_failed(db, experiment_id: int, error_message: str) -> None:
    db.rollback()
    experiment = db.get(Experiment, experiment_id)
    if experiment is None:
        return
    _finish(db, experiment, ExperimentStatus.FAILED, error_message=error_message)
    project = db.get(ProjectContext, experiment.project_id)
    if project is not None:
        project.error_message = error_message
        if not project.active_experiment_id:
            project.status = ProjectStatus.FAILED
    db.commit()


def _mark_cancelled(db, experiment_id: int) -> None:
    db.rollback()
    experiment = db.get(Experiment, experiment_id)
    if experiment is None:
        return
    if experiment.model_path:
        shutil.rmtree(experiment.model_path, ignore_errors=True)
    _finish(db, experiment, ExperimentStatus.CANCELLED, model_path=None)
    project = db.get(ProjectContext, experiment.project_id)
    if project is not None and not project.active_experiment_id:
        project.status = ProjectStatus.PENDING
    db.commit()


def run_experiment_training(experiment_id: int) -> None:
    db = SessionLocal()
    try:
        experiment = db.get(Experiment, experiment_id)
        if experiment is None:
            logger.error("Experiment %s not found; training aborted.", experiment_id)
            return
        project = db.get(ProjectContext, experiment.project_id)

        config = TrainingConfig(**(experiment.config or {}))
        save_path = experiment_save_path(project.id, experiment.id)
        experiment.status = ExperimentStatus.TRAINING.value
        experiment.started_at = _now()
        experiment.model_path = str(save_path)
        experiment.seed = config.seed
        project.error_message = None
        if not project.active_experiment_id:
            project.status = ProjectStatus.TRAINING
        db.commit()

        reporter = _ExperimentReporter(db, experiment)
        target_col = _get_target_column(db, project.id)
        if not project.openml_task_id:
            check_memory_for_training([project.file_path, project.test_file_path])
        started = time.perf_counter()
        if project.problem_type == "time_series":
            result = _train_time_series(
                db, project, target_col, config, save_path, reporter
            )
        else:
            result = _train_tabular(project, target_col, config, save_path, reporter)

        _finish(
            db,
            experiment,
            ExperimentStatus.READY,
            stage=None,
            problem_type=result.problem_type,
            best_model=result.best_model,
            main_metric=main_metric_of(result.problem_type, result.metrics),
            fit_seconds=round(time.perf_counter() - started, 1),
        )
        activate_experiment(db, project, experiment)
        db.commit()
        forget_predictor(str(save_path))

    except automl.TrainingCancelled:
        logger.info("Experiment %s cancelled by the user", experiment_id)
        _mark_cancelled(db, experiment_id)
    except UserFacingError as e:
        logger.warning("Experiment %s stopped: %s", experiment_id, e)
        _mark_failed(db, experiment_id, str(e))
    except MemoryError:
        logger.exception("Out of memory in experiment %s", experiment_id)
        _mark_failed(db, experiment_id, MEMORY_TRAINING_ERROR)
    except Exception:
        logger.exception("Error in experiment %s", experiment_id)
        _mark_failed(db, experiment_id, GENERIC_TRAINING_ERROR)
    finally:
        db.close()


def recover_interrupted_trainings() -> None:
    """Experiments left running by a server restart can never finish: fail them."""
    db = SessionLocal()
    try:
        running = (
            db.query(Experiment)
            .filter(
                Experiment.status.in_(
                    [ExperimentStatus.PENDING.value, ExperimentStatus.TRAINING.value]
                )
            )
            .all()
        )
        for experiment in running:
            _finish(
                db,
                experiment,
                ExperimentStatus.FAILED,
                error_message=INTERRUPTED_TRAINING_ERROR,
            )
            project = db.get(ProjectContext, experiment.project_id)
            if project is not None and not project.active_experiment_id:
                project.status = ProjectStatus.FAILED
                project.error_message = INTERRUPTED_TRAINING_ERROR
        db.commit()
    finally:
        db.close()
