"""Experiments of a project: create, list, activate, cancel and delete.

A project (dataset + column roles) can be trained many times with different
configurations; each run is an ``Experiment``. The *active* experiment is the
one whose model answers predictions; its model_path and problem_type are copied
onto the project so the prediction code only reads the project.
"""

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy.orm import Session

from db.models import DataDictionary, Experiment, ProjectContext, ProjectStatus
from schemas.enums import CriticalityEnum, ExperimentStatus
from schemas.training import TrainingConfig
from services.automl import (
    EVAL_METRICS,
    MAIN_METRIC,
    TABULAR_TIME_LIMIT,
    TIME_SERIES_PRESETS,
    TIME_SERIES_TIME_LIMIT,
)
from services.fairness import group_report, load_groups
from services.model_cache import forget_predictor
from services.shap_service import forget_explanations

RUNNING = (ExperimentStatus.PENDING.value, ExperimentStatus.TRAINING.value)

EXPERIMENT_NOT_FOUND = "Experimento no encontrado"


def forget_model(model_path: str) -> None:
    """Drop everything kept in memory about a model that is being deleted."""
    forget_predictor(model_path)
    forget_explanations(model_path)


def main_metric_of(problem_type: str | None, metrics: dict) -> dict | None:
    if problem_type not in MAIN_METRIC:
        return None
    name, higher_is_better = MAIN_METRIC[problem_type]
    value = metrics.get(name)
    if value is None and problem_type == "binary":
        name, value = "accuracy", metrics.get("accuracy")
    if value is None:
        return None
    return {"metric": name, "value": value, "higher_is_better": higher_is_better}


def activate_experiment(
    db: Session, project: ProjectContext, experiment: Experiment
) -> None:
    project.active_experiment_id = experiment.id
    project.model_path = experiment.model_path
    project.problem_type = experiment.problem_type
    project.status = ProjectStatus.READY
    project.error_message = None


def latest_experiment(db: Session, project_id: int) -> Experiment | None:
    return (
        db.query(Experiment)
        .filter(Experiment.project_id == project_id)
        .order_by(Experiment.id.desc())
        .first()
    )


def list_experiments(db: Session, project_id: int) -> list[Experiment]:
    return (
        db.query(Experiment)
        .filter(Experiment.project_id == project_id)
        .order_by(Experiment.id.desc())
        .all()
    )


def running_trainings(db: Session, user_id: int) -> list[dict]:
    """The user's queued or running trainings, in every project."""
    rows = (
        db.query(Experiment, ProjectContext.name)
        .join(ProjectContext, ProjectContext.id == Experiment.project_id)
        .filter(ProjectContext.user_id == user_id, Experiment.status.in_(RUNNING))
        .order_by(Experiment.id.desc())
        .all()
    )
    return [
        {
            "project_id": experiment.project_id,
            "project_name": name or f"Proyecto {experiment.project_id}",
            "experiment_id": experiment.id,
            "status": experiment.status,
        }
        for experiment, name in rows
    ]


def get_project_experiment(
    db: Session, project: ProjectContext, experiment_id: int
) -> Experiment:
    experiment = (
        db.query(Experiment)
        .filter(Experiment.id == experiment_id, Experiment.project_id == project.id)
        .first()
    )
    if experiment is None:
        raise HTTPException(status_code=404, detail=EXPERIMENT_NOT_FOUND)
    return experiment


def _requested_problem_types(project: ProjectContext) -> list[str]:
    kind = project.problem_type
    if kind == "time_series":
        return ["time_series"]
    if kind in ("binary", "multiclass", "regression"):
        return [kind]
    if kind == "classification":
        return ["binary", "multiclass"]
    return ["binary", "multiclass", "regression"]


def validate_config_for_project(
    db: Session, project: ProjectContext, config: TrainingConfig
) -> None:
    """Checks that need the project. Raises 400 with a message for the user."""
    kinds = _requested_problem_types(project)
    is_time_series = kinds == ["time_series"]

    if config.eval_metric is not None:
        allowed = sorted({m for kind in kinds for m in EVAL_METRICS[kind]})
        if config.eval_metric not in allowed:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"La métrica '{config.eval_metric}' no sirve para este proyecto. "
                    f"Elige una de: {', '.join(allowed)}."
                ),
            )

    if is_time_series:
        if config.presets not in TIME_SERIES_PRESETS:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Para series temporales la calidad puede ser media, alta o máxima."
                ),
            )
        if config.excluded_model_types:
            raise HTTPException(
                status_code=400,
                detail="Excluir familias de modelos solo está disponible para datos tabulares.",
            )
    elif config.prediction_length is not None:
        raise HTTPException(
            status_code=400,
            detail="El horizonte de predicción solo se usa en series temporales.",
        )

    if config.excluded_columns:
        entries = (
            db.query(DataDictionary)
            .filter(DataDictionary.project_id == project.id)
            .all()
        )
        known = {entry.column_name for entry in entries}
        protected = {
            entry.column_name
            for entry in entries
            if entry.is_target or entry.is_time_column or entry.is_id_column
        }
        unknown = [c for c in config.excluded_columns if c not in known]
        if unknown:
            raise HTTPException(
                status_code=400,
                detail=f"Estas columnas no están en el dataset: {', '.join(unknown)}.",
            )
        blocked = [c for c in config.excluded_columns if c in protected]
        if blocked:
            raise HTTPException(
                status_code=400,
                detail=(
                    "No puedes excluir la columna objetivo, la temporal ni las de ID: "
                    f"{', '.join(blocked)}."
                ),
            )
        if not is_time_series and len(known - set(config.excluded_columns)) < 2:
            raise HTTPException(
                status_code=400,
                detail="Deja al menos una columna además de la objetivo.",
            )


def create_experiment(
    db: Session, project: ProjectContext, config: TrainingConfig
) -> Experiment:
    running = (
        db.query(Experiment)
        .filter(Experiment.project_id == project.id, Experiment.status.in_(RUNNING))
        .first()
    )
    if running is not None:
        raise HTTPException(
            status_code=409,
            detail=(
                "Ya hay un entrenamiento en marcha en este proyecto. Espera a que "
                "termine o cancélalo antes de lanzar otro."
            ),
        )

    validate_config_for_project(db, project, config)
    experiment = Experiment(
        project_id=project.id,
        status=ExperimentStatus.PENDING.value,
        config=config.model_dump(),
        seed=config.seed,
        models_done=0,
        cancel_requested=False,
    )
    db.add(experiment)
    db.commit()
    db.refresh(experiment)
    return experiment


def request_cancel(db: Session, experiment: Experiment) -> Experiment:
    if experiment.status not in RUNNING:
        raise HTTPException(
            status_code=409, detail="Este experimento ya no se está entrenando."
        )
    experiment.cancel_requested = True
    db.commit()
    db.refresh(experiment)
    return experiment


def set_active(db: Session, project: ProjectContext, experiment: Experiment) -> None:
    if experiment.status != ExperimentStatus.READY.value or not experiment.model_path:
        raise HTTPException(
            status_code=400,
            detail="Solo puedes usar para predecir un experimento terminado con éxito.",
        )
    activate_experiment(db, project, experiment)
    db.commit()


def delete_experiment(
    db: Session, project: ProjectContext, experiment: Experiment
) -> None:
    if experiment.status in RUNNING:
        raise HTTPException(
            status_code=409,
            detail="Cancela el entrenamiento antes de borrar el experimento.",
        )
    if project.active_experiment_id == experiment.id:
        raise HTTPException(
            status_code=400,
            detail=(
                "Este es el modelo que usas para predecir. Activa otro experimento "
                "antes de borrarlo."
            ),
        )
    if experiment.model_path:
        forget_model(experiment.model_path)
        shutil.rmtree(experiment.model_path, ignore_errors=True)
    db.delete(experiment)
    db.commit()


def _elapsed_seconds(experiment: Experiment) -> float | None:
    if not experiment.started_at:
        return None
    started = experiment.started_at
    if started.tzinfo is None:  # SQLite drops the time zone
        started = started.replace(tzinfo=timezone.utc)
    end = experiment.finished_at or datetime.now(timezone.utc)
    if end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    return round((end - started).total_seconds(), 1)


def progress_of(experiment: Experiment, project: ProjectContext) -> dict:
    config = experiment.config or {}
    default_limit = (
        TIME_SERIES_TIME_LIMIT
        if project.problem_type == "time_series"
        else TABULAR_TIME_LIMIT
    )
    return {
        "stage": experiment.stage,
        "current_model": experiment.current_model,
        "models_done": experiment.models_done or 0,
        "models_total": experiment.models_total,
        "elapsed_seconds": _elapsed_seconds(experiment),
        "time_limit": config.get("time_limit") or default_limit,
        "cancel_requested": bool(experiment.cancel_requested),
    }


def summary_of(experiment: Experiment, project: ProjectContext) -> dict:
    return {
        "id": experiment.id,
        "project_id": experiment.project_id,
        "status": experiment.status,
        "config": experiment.config or {},
        "seed": experiment.seed,
        "problem_type": experiment.problem_type,
        "best_model": experiment.best_model,
        "main_metric": experiment.main_metric,
        "error_message": experiment.error_message,
        "created_at": experiment.created_at,
        "started_at": experiment.started_at,
        "finished_at": experiment.finished_at,
        "fit_seconds": experiment.fit_seconds,
        "is_active": project.active_experiment_id == experiment.id,
    }


def _read_json(path: Path):
    if not path.exists():
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def detail_of(experiment: Experiment, project: ProjectContext) -> dict:
    data = summary_of(experiment, project)
    if experiment.model_path and experiment.status == ExperimentStatus.READY.value:
        folder = Path(experiment.model_path)
        data["metrics"] = _read_json(folder / "metrics.json")
        data["leaderboard"] = _read_json(folder / "leaderboard.json")
        data["feature_importance"] = _read_json(folder / "feature_importance.json")
        data["prediction_seconds"] = _best_model_prediction_time(
            data["leaderboard"], experiment.best_model
        )
    return data


def _best_model_prediction_time(
    leaderboard: list[dict] | None, best_model: str | None
) -> float | None:
    """Seconds the chosen model took to predict the whole test set."""
    for row in leaderboard or []:
        if row.get("model") == best_model:
            return row.get("pred_time_test")
    return None


HIGH_CRITICALITY = CriticalityEnum.HIGH.value


def group_analysis_of(
    experiment: Experiment, project: ProjectContext, column: str | None
) -> dict:
    """Columns the test predictions can be grouped by and, if ``column`` is
    given, the per-group report. Older runs have no group file: empty lists."""
    groups = None
    if experiment.model_path and experiment.status == ExperimentStatus.READY.value:
        groups = load_groups(experiment.model_path)
    result = {
        "available": [],
        "suggested": [],
        "high_criticality": project.criticality == HIGH_CRITICALITY,
        "report": None,
    }
    if groups is None:
        return result
    frame, meta = groups
    result["available"] = list(meta["columns"])
    result["suggested"] = meta.get("suggested", [])
    if column:
        if column not in meta["columns"]:
            raise HTTPException(
                status_code=400,
                detail="Esa columna no se puede usar para agrupar los resultados.",
            )
        metrics = _read_json(Path(experiment.model_path) / "metrics.json") or {}
        classes = metrics.get("class_names") or []
        positive = str(classes[1]) if len(classes) == 2 else None
        result["report"] = group_report(
            frame, meta, column, experiment.problem_type, positive_class=positive
        )
    return result


def project_overview(db: Session, project: ProjectContext) -> dict:
    experiments = list_experiments(db, project.id)
    return {
        "id": project.id,
        "name": project.name,
        "status": project.status,
        "problem_type": project.problem_type,
        "criticality": project.criticality,
        "openml_task_id": project.openml_task_id,
        "active_experiment_id": project.active_experiment_id,
        "has_test_file": bool(project.test_file_path),
        "experiments": len(experiments),
        "ready_experiments": sum(
            1 for e in experiments if e.status == ExperimentStatus.READY.value
        ),
    }
