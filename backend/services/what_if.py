"""What-If simulator: the inputs a trained tabular model expects and the
prediction for one hand-written row.

The form is built from files stored at training: ``train_sample.csv`` (types and
typical values) and ``feature_ranges.json`` (ranges and known categories). Both
come from the training split only.
"""

from pathlib import Path
from typing import Any

import pandas as pd

from services.errors import UserFacingError
from services.input_checks import load_feature_ranges, out_of_range
from services.prediction import _format_tabular_predictions

TRUE_TEXT = {"true", "1", "sí", "si"}
FALSE_TEXT = {"false", "0", "no"}


def _is_bool(series: pd.Series) -> bool:
    return pd.api.types.is_bool_dtype(series) or (
        series.notna().any() and series.dropna().map(type).eq(bool).all()
    )


def _numeric_field(series: pd.Series, info: dict) -> dict[str, Any]:
    values = series.dropna()
    if values.empty:
        return {"kind": "numeric"}
    integer = bool((values == values.round()).all())
    median = float(values.median())
    return {
        "kind": "numeric",
        "integer": integer,
        "default": int(round(median)) if integer else round(median, 4),
        "min": info.get("min", float(values.min())),
        "max": info.get("max", float(values.max())),
    }


def _field(series: pd.Series, info: dict) -> dict[str, Any]:
    known = series.dropna()
    if _is_bool(series):
        return {"kind": "boolean", "default": bool(known.mode().iloc[0])}
    if pd.api.types.is_numeric_dtype(series):
        return _numeric_field(series, info)
    default = str(known.mode().iloc[0]) if not known.empty else None
    if info.get("kind") == "categorical":
        return {"kind": "categorical", "default": default, "options": info["values"]}
    return {"kind": "text", "default": default}


def input_fields(
    model_dir: str, label: str | None, descriptions: dict[str, str] | None = None
) -> list[dict[str, Any]]:
    """Every column the model needs, in training order, without the target."""
    sample = pd.read_csv(Path(model_dir) / "train_sample.csv")
    ranges = load_feature_ranges(model_dir) or {}
    descriptions = descriptions or {}
    return [
        {
            "name": column,
            "description": descriptions.get(column) or "",
            **_field(sample[column], ranges.get(column, {})),
        }
        for column in sample.columns
        if column != label
    ]


def _number(value: Any, integer: bool) -> float | int:
    number = float(value.strip().replace(",", ".") if isinstance(value, str) else value)
    if number != number or number in (float("inf"), float("-inf")):
        raise ValueError(value)
    return int(number) if integer and number.is_integer() else number


def _boolean(value: Any) -> bool:
    text = str(value).strip().lower()
    if text in TRUE_TEXT:
        return True
    if text in FALSE_TEXT:
        return False
    raise ValueError(value)


def build_row(values: dict[str, Any], fields: list[dict[str, Any]]) -> pd.DataFrame:
    """The form's answers as a one-row table with the training types. Empty
    answers become missing values, which AutoGluon handles; keys the model does
    not know are ignored."""
    row: dict[str, Any] = {}
    invalid = []
    for field in fields:
        value = values.get(field["name"])
        if value is None or (isinstance(value, str) and not value.strip()):
            row[field["name"]] = float("nan") if field["kind"] == "numeric" else None
            continue
        try:
            if field["kind"] == "numeric":
                row[field["name"]] = _number(value, field.get("integer", False))
            elif field["kind"] == "boolean":
                row[field["name"]] = _boolean(value)
            else:
                row[field["name"]] = str(value)
        except (TypeError, ValueError):
            invalid.append(field["name"])
    if invalid:
        raise UserFacingError(
            f"Revisa estos valores, no tienen el formato esperado: {', '.join(invalid)}."
        )
    if all(pd.isna(value) for value in row.values()):
        raise UserFacingError("Rellena al menos un valor para poder predecir.")
    return pd.DataFrame([row])


def predict_row(predictor, row: pd.DataFrame, model_dir: str) -> dict[str, Any]:
    prediction = predictor.predict(row)
    probabilities = None
    if predictor.problem_type in ("binary", "multiclass"):
        probabilities = predictor.predict_proba(row)
    ranges = load_feature_ranges(model_dir)
    [result] = _format_tabular_predictions(
        prediction,
        row,
        probabilities,
        out_of_range(row, ranges) if ranges else None,
    )
    data = result.model_dump()
    if probabilities is not None:
        data["probabilities"] = {
            str(name): round(float(value), 4)
            for name, value in probabilities.iloc[0].items()
        }
    return data
