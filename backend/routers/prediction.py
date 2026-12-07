import json
import logging
import pandas as pd
from pathlib import Path


from typing import List
from autogluon.tabular import TabularPredictor
from autogluon.timeseries import TimeSeriesPredictor
from fastapi import APIRouter, Depends, File, HTTPException, Body, UploadFile

from services.prediction import (
    _format_tabular_predictions,
    _build_batch_response,
    _drop_target,
    _format_timeseries_predictions,
    _project_ready,
    _is_time_series_problem,
    _get_target_entry,
    _load_upload_dataframe,
)
from services.input_checks import load_feature_ranges, out_of_range
from services.model_cache import load_cached_predictor
from services.shap_service import explain_tabular_prediction, shap_cost
from services.timeseries_service import build_timeseries_input
from schemas.project import (
    BatchPredictionResponse,
)
from sqlalchemy.orm import Session
from db.database import get_db
from db.models import ProjectContext, ProjectStatus, DataDictionary, User
from services.auth_utils import get_current_user
from services.project_access import get_owned_project, require_model
from services.dataset_loader import (
    _extract_attribute_descriptions,
)
from schemas import ProjectReadyResponse

logger = logging.getLogger(__name__)

prediction_router = APIRouter()

# Every /{project_id}/... endpoint loads the project through get_owned_project,
# which answers 404 when the project belongs to another user.


def _predict_tabular_batch(
    project_id: int,
    project: ProjectContext,
    df_input: pd.DataFrame,
    target_entry: DataDictionary | None,
) -> BatchPredictionResponse:
    df_input = _drop_target(df_input, target_entry)
    predictor = load_cached_predictor(project_id, project.model_path, TabularPredictor)
    predictions = predictor.predict(df_input)
    probabilities = None
    if predictor.problem_type in ("binary", "multiclass"):
        try:
            probabilities = predictor.predict_proba(df_input)
        except Exception:
            logger.exception("Could not compute prediction probabilities")
    ranges = load_feature_ranges(project.model_path)
    notes = out_of_range(df_input, ranges) if ranges else None
    return _build_batch_response(
        project_id,
        _format_tabular_predictions(predictions, df_input, probabilities, notes),
    )


def _predict_timeseries_batch(
    project_id: int,
    project: ProjectContext,
    df_input: pd.DataFrame,
    db: Session,
) -> BatchPredictionResponse:
    predictor = load_cached_predictor(
        project_id, project.model_path, TimeSeriesPredictor
    )
    ts_input = build_timeseries_input(
        df_input,
        db,
        project_id,
        _get_target_entry(db, project_id),
        require_target=True,
    )
    forecast_df = predictor.predict(ts_input).reset_index()
    return _build_batch_response(
        project_id, _format_timeseries_predictions(forecast_df)
    )


# Endpoint para obtener todos los modelos listos para predecir
@prediction_router.get("/ready-models", response_model=List[ProjectReadyResponse])
async def get_ready_models(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ready_models = (
        db.query(ProjectContext)
        .filter(
            ProjectContext.status == ProjectStatus.READY,
            ProjectContext.user_id == current_user.id,
        )
        .all()
    )

    if not ready_models:
        raise HTTPException(
            status_code=404, detail="No hay modelos listos para predecir"
        )

    response = []
    for project in ready_models:
        dataset_attributes = _extract_attribute_descriptions(
            project.dataset_description
        )
        attributes = []
        for k, v in dataset_attributes.items():
            nuevo_item = {"name": k, "description": v}
            attributes.append(nuevo_item)

        response.append(
            {
                "id": project.id,
                "name": project.name,
                "status": project.status,
                "criticality": project.criticality,
                "problem_type": project.problem_type,
                "openml_task_id": project.openml_task_id,
                "dataset_description": project.dataset_description,
                "dataset_attributes": attributes,
            }
        )

    return response


# Endpoint para consultar las métricas de un modelo entrenado
@prediction_router.get("/{project_id}/metrics")
def get_model_metrics(
    project_id: int,
    project: ProjectContext = Depends(get_owned_project),
):
    require_model(project)
    _project_ready(project)

    metrics_path = Path(project.model_path) / "metrics.json"

    if not metrics_path.exists():
        raise HTTPException(status_code=404, detail="Archivo de métricas no encontrado")

    with open(metrics_path, "r") as f:
        metrics_data = json.load(f)

    return metrics_data


# Endpoint para obtener el mejor modelo para un proyecto
@prediction_router.get("/{project_id}/best-model")
def get_best_model(
    project_id: int,
    project: ProjectContext = Depends(get_owned_project),
):
    require_model(project)
    _project_ready(project)

    try:
        if _is_time_series_problem(project.problem_type):
            predictor = TimeSeriesPredictor.load(project.model_path)
        else:
            predictor = TabularPredictor.load(project.model_path)

        if hasattr(predictor, "get_model_best"):
            best_model = predictor.get_model_best()
        else:
            leaderboard = predictor.leaderboard(silent=True)
            best_model = leaderboard.iloc[0]["model"] if not leaderboard.empty else None

    except HTTPException:
        raise
    except Exception:
        logger.exception("Could not get best model for project %s", project_id)
        raise HTTPException(
            status_code=500, detail="No se pudo determinar el mejor modelo."
        )

    return {"best_model": str(best_model) if best_model else None}


# Endpoint para obtener la importancia de las variables de un modelo entrenado
@prediction_router.get("/{project_id}/feature-importance")
def get_feature_importance(
    project_id: int,
    project: ProjectContext = Depends(get_owned_project),
):
    require_model(project)

    fi_path = Path(project.model_path) / "feature_importance.json"

    if not fi_path.exists():
        raise HTTPException(
            status_code=404, detail="Archivo de importancia de variables no encontrado"
        )

    with open(fi_path, "r") as f:
        fi_data = json.load(f)

    return fi_data


# Endpoint para realizar predicciones por lotes
@prediction_router.post(
    "/{project_id}/predict-batch", response_model=BatchPredictionResponse
)
async def make_batch_prediction(
    project_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    require_model(project)
    df_input = await _load_upload_dataframe(file)
    target_col = _get_target_entry(db, project_id)

    try:
        if _is_time_series_problem(project.problem_type):
            return _predict_timeseries_batch(
                project_id,
                project,
                df_input,
                db,
            )

        return _predict_tabular_batch(project_id, project, df_input, target_col)

    except HTTPException:
        raise
    except Exception:
        logger.exception("Batch prediction failed for project %s", project_id)
        raise HTTPException(
            status_code=500,
            detail=(
                "No se pudo completar la predicción. Comprueba que el archivo "
                "tiene las mismas columnas que los datos de entrenamiento."
            ),
        )


# How long one SHAP explanation will take with the active model, asked before
# computing one so the UI can warn first.
@prediction_router.get("/predict/explain/{project_id}/cost")
def get_explanation_cost(
    project_id: int,
    project: ProjectContext = Depends(get_owned_project),
):
    if _is_time_series_problem(project.problem_type) or not project.model_path:
        return {"estimated_seconds": None, "slow": False, "reasons": []}
    return shap_cost(project.model_path)


# Endpoint para explicar una predicción individual usando SHAP
@prediction_router.post("/predict/explain/{project_id}")
async def explain_single_prediction(
    project_id: int,
    row_data: dict = Body(...),
    project: ProjectContext = Depends(get_owned_project),
):

    try:
        if _is_time_series_problem(project.problem_type):
            raise HTTPException(
                status_code=400,
                detail="La explicación SHAP no está disponible para modelos de series temporales.",
            )

        predictor = load_cached_predictor(
            project_id, project.model_path, TabularPredictor
        )
        return explain_tabular_prediction(project, predictor, row_data)

    except HTTPException:
        raise
    except Exception:
        logger.exception("SHAP explanation failed for project %s", project_id)
        raise HTTPException(
            status_code=500, detail="No se pudo calcular la explicación SHAP."
        )


# Endpoint para obtener el diccionario de datos de un proyecto
@prediction_router.get("/predict/get-data-dictionary/{project_id}")
async def get_data_dictionary(
    project_id: int,
    db: Session = Depends(get_db),
    project: ProjectContext = Depends(get_owned_project),
):
    try:
        dictionary = (
            db.query(DataDictionary)
            .filter(DataDictionary.project_id == project_id)
            .all()
        )

        return dictionary

    except HTTPException:
        raise
    except Exception:
        logger.exception("Could not load data dictionary for project %s", project_id)
        raise HTTPException(
            status_code=500,
            detail="No se pudo obtener el diccionario de datos.",
        )
