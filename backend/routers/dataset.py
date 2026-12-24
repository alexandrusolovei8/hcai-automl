import io
import logging

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Body,
    Depends,
    File,
    HTTPException,
    UploadFile,
)
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

import db.models as models
from db.database import get_db
from db.models import ProjectContext, User
from schemas import (
    ActiveTraining,
    ColumnUploadResponse,
    ExperimentDetail,
    ExperimentStatus,
    ExperimentSummary,
    OpenMLColumnsResponse,
    ProjectConfigurationResponse,
    ProjectCreate,
    ProjectOverview,
    ProjectStatus,
    TrainingConfig,
    TrainingStartResponse,
    TrainingStatusResponse,
)
from schemas.data_quality import DataQualityReport, DataQualityRequest, GroupAnalysis
from schemas.sample_dataset import SampleDatasetLoaded, SampleDatasetSummary
from services import experiments as experiment_service
from services import sample_datasets
from services.auth_utils import get_current_user
from services.automl import (
    EVAL_METRICS,
    TABULAR_TIME_LIMIT,
    TIME_SERIES_PRESETS,
    TIME_SERIES_TIME_LIMIT,
)
from services.data_quality import confirm_likely_ids, profile_dataset
from services.dataset_loader import (
    get_openml_columns,
    load_column_names,
    load_dataframe_sample,
    load_from_openml,
    load_full_column,
)
from services.dataset_training import run_experiment_training
from services.project_access import get_owned_project
from services.projects import delete_project
from services.uploads import resolve_user_dataset, save_upload, user_datasets_dir

logger = logging.getLogger(__name__)

project_router = APIRouter()

# The data-quality report of a large file is computed on a seeded random sample
# of this many rows, so a 300 MB upload does not exhaust the backend's memory.
DATA_QUALITY_MAX_ROWS = 20_000

OPENML_ERROR = (
    "No se pudo leer la tarea de OpenML. Comprueba el número de tarea "
    "e inténtalo de nuevo."
)


# Start a new experiment (training run) of the project. The body is optional:
# without it the defaults reproduce the original training configuration.
@project_router.post("/{project_id}/train", response_model=TrainingStartResponse)
def start_training(
    project_id: int,
    background_tasks: BackgroundTasks,
    config: TrainingConfig | None = Body(default=None),
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    experiment = experiment_service.create_experiment(
        db, project, config or TrainingConfig()
    )
    background_tasks.add_task(run_experiment_training, experiment.id)

    return {
        "message": "Entrenamiento iniciado",
        "project_id": project.id,
        "experiment_id": experiment.id,
        "status": experiment.status,
    }


# Status of the project's latest experiment, with its progress.
@project_router.get("/{project_id}/status", response_model=TrainingStatusResponse)
def get_training_status(
    project_id: int,
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    experiment = experiment_service.latest_experiment(db, project.id)
    if experiment is None:
        return {
            "project_id": project.id,
            "status": ExperimentStatus.PENDING,
            "problem_type": project.problem_type,
            "error_message": project.error_message,
        }

    return {
        "project_id": project.id,
        "experiment_id": experiment.id,
        "status": experiment.status,
        "problem_type": experiment.problem_type or project.problem_type,
        "error_message": experiment.error_message,
        "progress": experiment_service.progress_of(experiment, project),
    }


@project_router.get("/{project_id}/experiments", response_model=list[ExperimentSummary])
def list_project_experiments(
    project_id: int,
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    return [
        experiment_service.summary_of(experiment, project)
        for experiment in experiment_service.list_experiments(db, project.id)
    ]


@project_router.get(
    "/{project_id}/experiments/{experiment_id}", response_model=ExperimentDetail
)
def get_project_experiment(
    project_id: int,
    experiment_id: int,
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    experiment = experiment_service.get_project_experiment(db, project, experiment_id)
    return experiment_service.detail_of(experiment, project)


# How the experiment's model does for each group of a column (test set), with
# fairness metrics for binary classification. Without a column: which columns
# can be used and which look sensitive.
@project_router.get(
    "/{project_id}/experiments/{experiment_id}/groups", response_model=GroupAnalysis
)
def get_experiment_groups(
    project_id: int,
    experiment_id: int,
    column: str | None = None,
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    experiment = experiment_service.get_project_experiment(db, project, experiment_id)
    return experiment_service.group_analysis_of(experiment, project, column)


# Use this experiment's model for predictions.
@project_router.post(
    "/{project_id}/experiments/{experiment_id}/activate",
    response_model=ExperimentSummary,
)
def activate_project_experiment(
    project_id: int,
    experiment_id: int,
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    experiment = experiment_service.get_project_experiment(db, project, experiment_id)
    experiment_service.set_active(db, project, experiment)
    return experiment_service.summary_of(experiment, project)


# Ask a running experiment to stop. Tabular training stops before its next
# model; time series stop when the current stage ends.
@project_router.post(
    "/{project_id}/experiments/{experiment_id}/cancel",
    response_model=ExperimentSummary,
)
def cancel_project_experiment(
    project_id: int,
    experiment_id: int,
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    experiment = experiment_service.get_project_experiment(db, project, experiment_id)
    experiment_service.request_cancel(db, experiment)
    return experiment_service.summary_of(experiment, project)


@project_router.delete("/{project_id}/experiments/{experiment_id}", status_code=204)
def delete_project_experiment(
    project_id: int,
    experiment_id: int,
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    experiment = experiment_service.get_project_experiment(db, project, experiment_id)
    experiment_service.delete_experiment(db, project, experiment)


# The caller's projects with how many experiments each has (for "Mis experimentos").
@project_router.get("/projects", response_model=list[ProjectOverview])
def list_my_projects(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    projects = (
        db.query(ProjectContext)
        .filter(ProjectContext.user_id == current_user.id)
        .order_by(ProjectContext.id.desc())
        .all()
    )
    return [experiment_service.project_overview(db, p) for p in projects]


# Trainings queued or running now, for the indicator in the navigation bar.
@project_router.get("/active-trainings", response_model=list[ActiveTraining])
def list_active_trainings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return experiment_service.running_trainings(db, current_user.id)


# Delete a project with its experiments, trained models and uploaded files.
@project_router.delete("/{project_id}", status_code=204)
def delete_my_project(
    project_id: int,
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    delete_project(db, project)


# Bundled example datasets, to try the app without a file.
@project_router.get("/samples", response_model=list[SampleDatasetSummary])
def list_sample_datasets(current_user: User = Depends(get_current_user)):
    return [
        SampleDatasetSummary.model_validate(sample, from_attributes=True)
        for sample in sample_datasets.list_samples()
    ]


# Copy an example into the caller's uploads and return the project form filled in.
@project_router.post("/samples/{key}/load", response_model=SampleDatasetLoaded)
def load_sample_dataset(key: str, current_user: User = Depends(get_current_user)):
    return sample_datasets.load_sample(current_user, key)


# Choices for the training configuration form (the UI does not hard-code them).
@project_router.get("/training-options")
def get_training_options(current_user: User = Depends(get_current_user)):
    defaults = TrainingConfig().model_dump()
    return {
        "defaults": defaults,
        "default_time_limit": {
            "tabular": TABULAR_TIME_LIMIT,
            "time_series": TIME_SERIES_TIME_LIMIT,
        },
        "presets": ["medium_quality", "good_quality", "high_quality", "best_quality"],
        "time_series_presets": list(TIME_SERIES_PRESETS),
        "eval_metrics": EVAL_METRICS,
        "model_families": ["GBM", "CAT", "XGB", "RF", "XT", "NN_TORCH", "FASTAI"],
    }


# Upload a dataset and return its columns. The response's file_path is only the
# stored file name; /save-configuration maps it back to the caller's folder.
@project_router.post("/get-columns", response_model=ColumnUploadResponse)
def get_columns_from_dataset(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    path = save_upload(file, user_datasets_dir(current_user))

    try:
        columns = load_column_names(str(path))
    except Exception:
        logger.exception("Could not read uploaded dataset %s", path.name)
        path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=400,
            detail=(
                "No se pudo leer el archivo. Comprueba que el formato y el "
                "contenido son correctos."
            ),
        )

    return {"columns": columns, "file_path": path.name}


# Data-quality report of an uploaded file or an OpenML task, shown in the
# columns step. OpenML is checked on its training split only: its test split is
# kept apart for evaluation, so the user never tunes the data by looking at it.
@project_router.post("/data-quality", response_model=DataQualityReport)
def get_data_quality(
    request: DataQualityRequest,
    current_user: User = Depends(get_current_user),
):
    if request.openml_task_id:
        try:
            X_train, y_train, _, _, label = load_from_openml(request.openml_task_id)
        except Exception:
            logger.exception("Could not load OpenML task %s", request.openml_task_id)
            raise HTTPException(status_code=400, detail=OPENML_ERROR)
        df = X_train.assign(**{label: y_train})
        total_rows = len(df)
    elif request.file_path:
        path = resolve_user_dataset(current_user, request.file_path)
        try:
            df, total_rows = load_dataframe_sample(path, DATA_QUALITY_MAX_ROWS)
        except Exception:
            logger.exception("Could not read dataset for the data-quality report")
            raise HTTPException(
                status_code=400, detail="No se pudo leer el archivo del dataset."
            )
    else:
        raise HTTPException(status_code=422, detail="Indica el dataset que revisar.")

    report = profile_dataset(
        df,
        target=request.target,
        problem_type=request.problem_type,
        skip_columns=tuple(request.skip_columns),
    )
    if total_rows > len(df):
        report["rows"] = total_rows
        report["sampled_rows"] = len(df)
        if request.file_path:
            report = confirm_likely_ids(
                report, lambda column: load_full_column(path, column)
            )
    return report


# Endpoint para obtener las columnas de un dataset de OpenML
@project_router.get("/get-columns-openml", response_model=OpenMLColumnsResponse)
def get_columns_from_openml(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    try:
        return get_openml_columns(task_id)
    except Exception:
        logger.exception("Could not read OpenML task %s", task_id)
        raise HTTPException(status_code=400, detail=OPENML_ERROR)


# Endpoint para descargar el dataset de test de un proyecto de OpenML
@project_router.get("/openml-test")
def download_openml_test(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    try:
        _, _, X_test, _, _ = load_from_openml(task_id)
    except Exception:
        logger.exception("Could not load OpenML test split for task %s", task_id)
        raise HTTPException(status_code=400, detail=OPENML_ERROR)

    csv_buffer = io.StringIO()  # Buffer para almacenar el CSV en memoria
    X_test.to_csv(csv_buffer, index=False)
    csv_bytes = csv_buffer.getvalue().encode("utf-8")

    filename = f"openml_{task_id}_test.csv"
    headers = {
        "Content-Disposition": f"attachment; filename={filename}"
    }  # Cabecera para forzar la descarga del archivo
    return StreamingResponse(iter([csv_bytes]), media_type="text/csv", headers=headers)


# Endpoint para guardar la configuración del proyecto en la base de datos
@project_router.post("/save-configuration", response_model=ProjectConfigurationResponse)
def create_project_configuration(
    config_data: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # The client only sends back file names returned by /get-columns; they are
    # resolved inside the caller's own folder, never used as paths.
    if config_data.openml_task_id:
        file_path, test_file_path = "", None
    else:
        file_path = resolve_user_dataset(current_user, config_data.file_path)
        test_file_path = (
            resolve_user_dataset(current_user, config_data.test_file_path)
            if config_data.test_file_path
            else None
        )

    db_context = models.ProjectContext(
        user_id=current_user.id,
        name=config_data.name,
        scope=config_data.scope,
        criticality=config_data.criticality,
        problem_type=config_data.problem_type,
        file_path=file_path,
        test_file_path=test_file_path,
        openml_task_id=config_data.openml_task_id,
        dataset_description=config_data.dataset_description,
        status=ProjectStatus.PENDING,
    )

    db.add(db_context)
    db.flush()

    try:
        dictionary_entries = []
        for col in config_data.columns:
            new_entry = models.DataDictionary(
                project_id=db_context.id,
                column_name=col.column_name,
                user_description=col.user_description,
                is_target=col.is_target,
                is_time_column=col.is_time_column,
                is_id_column=col.is_id_column,
            )
            dictionary_entries.append(new_entry)

        db.add_all(dictionary_entries)
        db.commit()

        return {
            "status": db_context.status,
            "project_id": db_context.id,
            "columns_saved": len(dictionary_entries),
            "message": "Proyecto configurado exitosamente",
        }

    except Exception as e:
        db.rollback()
        raise e
