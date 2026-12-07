import os
import tempfile
from typing import Any

import pandas as pd
from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session

from db.models import DataDictionary, ProjectContext, ProjectStatus
from schemas.project import BatchPredictionResponse, BatchPredictionRow
from services.dataset_loader import load_dataframe_by_type
from services.metrics_calculator import _to_jsonable


def _get_project(
    db: Session,
    project_id: int,
    *,
    detail: str = "Proyecto no encontrado",
) -> ProjectContext:
    project = db.query(ProjectContext).filter(ProjectContext.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail=detail)
    return project


def _get_model(
    db: Session,
    project_id: int,
    *,
    detail: str = "Proyecto o modelo no encontrado",
) -> ProjectContext:
    project = db.query(ProjectContext).filter(ProjectContext.id == project_id).first()
    if not project or not project.model_path:
        raise HTTPException(status_code=404, detail=detail)
    return project


def _project_ready(project: ProjectContext) -> None:
    if project.status != ProjectStatus.READY:
        raise HTTPException(status_code=400, detail="El modelo aún no está listo")


def _is_time_series_problem(problem_type: str | None) -> bool:
    if not problem_type:
        return False
    return problem_type.lower() in ["time_series", "timeseries"]


def _get_target_entry(db: Session, project_id: int) -> DataDictionary | None:
    return (
        db.query(DataDictionary)
        .filter(
            DataDictionary.project_id == project_id,
            DataDictionary.is_target.is_(True),
        )
        .first()
    )


async def _load_upload_dataframe(file: UploadFile) -> pd.DataFrame:
    try:
        contents = await file.read()
        _, extension = os.path.splitext(file.filename)
        extension = extension.lower()

        with tempfile.NamedTemporaryFile(delete=False, suffix=extension) as tmp:
            tmp.write(contents)
            tmp_path = tmp.name

        try:
            return load_dataframe_by_type(tmp_path)
        finally:
            os.unlink(tmp_path)

    except Exception as e:
        raise HTTPException(
            status_code=400, detail=f"Error al leer el archivo: {str(e)}"
        )


def _drop_target(
    df_input: pd.DataFrame, target_entry: DataDictionary | None
) -> pd.DataFrame:
    if target_entry and target_entry.column_name in df_input.columns:
        return df_input.drop(columns=[target_entry.column_name])
    return df_input


def _build_batch_response(
    project_id: int, predictions: list[BatchPredictionRow]
) -> BatchPredictionResponse:
    return BatchPredictionResponse(
        project_id=project_id,
        total_rows=len(predictions),
        predictions=predictions,
    )


def _format_timeseries_predictions(
    forecast_df: pd.DataFrame,
) -> list[BatchPredictionRow]:
    formatted_results = []
    for index, row in forecast_df.iterrows():
        original_data = {
            "item_id": row.get("item_id"),
            "timestamp": str(row.get("timestamp")),
        }
        formatted_results.append(
            BatchPredictionRow(
                row_id=index + 1,
                prediction=str(row.get("mean")),
                original_data=_to_jsonable(original_data),
            )
        )
    return formatted_results


def _format_tabular_predictions(
    predictions: pd.Series, df_input: pd.DataFrame
) -> list[BatchPredictionRow]:
    original_data = df_input.to_dict(orient="records")
    formatted_results = []
    for index, (pred, row_data) in enumerate(zip(predictions, original_data)):
        formatted_results.append(
            BatchPredictionRow(
                row_id=index + 1,
                prediction=str(pred),
                original_data=_to_jsonable(row_data),
            )
        )
    return formatted_results
