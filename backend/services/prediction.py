import logging
import tempfile
from pathlib import Path

import pandas as pd
from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session

from db.models import DataDictionary, ProjectContext, ProjectStatus
from schemas.project import BatchPredictionResponse, BatchPredictionRow
from services.dataset_loader import load_dataframe_by_type
from services.metrics_calculator import _to_jsonable
from services.uploads import save_upload

logger = logging.getLogger(__name__)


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
    # Same extension and size checks as dataset uploads; the file is temporary.
    with tempfile.TemporaryDirectory() as tmp_dir:
        path = await save_upload(file, Path(tmp_dir))
        try:
            return load_dataframe_by_type(str(path))
        except Exception:
            logger.exception("Could not read prediction upload")
            raise HTTPException(
                status_code=400,
                detail=(
                    "No se pudo leer el archivo. Comprueba que el formato y el "
                    "contenido son correctos."
                ),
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


# A prediction is "low confidence" when the model gives its chosen class less
# than this probability. With two classes 0.6 is barely better than a coin; with
# more classes the bar is lower because the probability is spread out.
LOW_CONFIDENCE_BINARY = 0.6
LOW_CONFIDENCE_MULTICLASS = 0.5
LOWER_QUANTILE, UPPER_QUANTILE = "0.1", "0.9"


def confidence_of(
    probabilities: pd.DataFrame, predictions
) -> tuple[list[float], list[bool]]:
    """Probability the model gives to the class it *predicted*, per row, and
    whether it is low. ``probabilities`` is ``predict_proba`` output (one column
    per class). Not simply the highest probability: AutoGluon may calibrate the
    binary decision threshold away from 0.5, so the predicted class can be the
    less likely one."""
    threshold = (
        LOW_CONFIDENCE_BINARY
        if probabilities.shape[1] <= 2
        else LOW_CONFIDENCE_MULTICLASS
    )
    columns = probabilities.columns.get_indexer(list(predictions))
    values = probabilities.to_numpy()
    chosen = [
        float(values[i, c]) if c >= 0 else float(values[i].max())
        for i, c in enumerate(columns)
    ]
    return [round(v, 4) for v in chosen], [v < threshold for v in chosen]


def _optional_float(value) -> float | None:
    return None if value is None or pd.isna(value) else float(value)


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
                lower=_optional_float(row.get(LOWER_QUANTILE)),
                upper=_optional_float(row.get(UPPER_QUANTILE)),
            )
        )
    return formatted_results


def _format_tabular_predictions(
    predictions: pd.Series,
    df_input: pd.DataFrame,
    probabilities: pd.DataFrame | None = None,
    out_of_range: list[list[str]] | None = None,
) -> list[BatchPredictionRow]:
    original_data = df_input.to_dict(orient="records")
    confidence, low = (
        confidence_of(probabilities, predictions)
        if probabilities is not None
        else ([None] * len(df_input), [False] * len(df_input))
    )
    notes = out_of_range or [[] for _ in range(len(df_input))]
    formatted_results = []
    for index, (pred, row_data) in enumerate(zip(predictions, original_data)):
        formatted_results.append(
            BatchPredictionRow(
                row_id=index + 1,
                prediction=str(pred),
                original_data=_to_jsonable(row_data),
                confidence=confidence[index],
                low_confidence=low[index],
                out_of_range=notes[index],
            )
        )
    return formatted_results
