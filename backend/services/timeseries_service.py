import pandas as pd
from autogluon.timeseries import TimeSeriesDataFrame
from fastapi import HTTPException
from sqlalchemy.orm import Session

from db.models import DataDictionary
from services.dataset_training import _build_timeseries_dataframe


def _get_time_entry(db: Session, project_id: int) -> DataDictionary | None:
    return (
        db.query(DataDictionary)
        .filter(
            DataDictionary.project_id == project_id,
            DataDictionary.is_time_column.is_(True),
        )
        .first()
    )


def _get_id_entries(db: Session, project_id: int) -> list[DataDictionary]:
    return (
        db.query(DataDictionary)
        .filter(
            DataDictionary.project_id == project_id,
            DataDictionary.is_id_column.is_(True),
        )
        .all()
    )


def build_timeseries_input(
    df_input: pd.DataFrame,
    db: Session,
    project_id: int,
    target_entry: DataDictionary | None,
    *,
    require_target: bool,
) -> TimeSeriesDataFrame:
    time_entry = _get_time_entry(db, project_id)
    id_entries = _get_id_entries(db, project_id)

    if not time_entry:
        raise HTTPException(
            status_code=400, detail="No hay una columna temporal configurada."
        )

    if time_entry.column_name not in df_input.columns:
        raise HTTPException(
            status_code=400,
            detail=f"El archivo no contiene la columna '{time_entry.column_name}'.",
        )

    if require_target and (
        not target_entry or target_entry.column_name not in df_input.columns
    ):
        raise HTTPException(
            status_code=400,
            detail="Para entrenar series debes subir histórico con la columna objetivo.",
        )

    time_col = time_entry.column_name
    id_cols = [entry.column_name for entry in id_entries] if id_entries else None
    target_col = (
        target_entry.column_name
        if target_entry and target_entry.column_name in df_input.columns
        else None
    )

    try:
        return _build_timeseries_dataframe(
            df=df_input, time_col=time_col, id_cols=id_cols, target_col=target_col
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
