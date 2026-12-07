"""What the model saw at training, and which new rows fall outside it (no database).

``feature_ranges`` is stored next to the model as ``feature_ranges.json``: the
min / max of each numeric feature and the known values of each categorical one.
At prediction time ``out_of_range`` lists, per row, the values the model never
saw, so the UI can say "this prediction is an extrapolation".
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

RANGES_FILE = "feature_ranges.json"
MAX_KNOWN_VALUES = 200  # beyond this a text column is free text: not checked


def feature_ranges(train_data: pd.DataFrame, label: str) -> dict:
    ranges: dict[str, dict] = {}
    for column in train_data.columns:
        if column == label:
            continue
        series = train_data[column]
        if pd.api.types.is_bool_dtype(series):
            continue
        if pd.api.types.is_numeric_dtype(series):
            values = series.dropna()
            if values.empty:
                continue
            ranges[str(column)] = {
                "kind": "numeric",
                "min": float(values.min()),
                "max": float(values.max()),
            }
        else:
            known = series.dropna().astype(str).unique()
            if 0 < len(known) <= MAX_KNOWN_VALUES:
                ranges[str(column)] = {"kind": "categorical", "values": sorted(known)}
    return ranges


def write_feature_ranges(train_data: pd.DataFrame, label: str, save_path) -> None:
    with open(Path(save_path) / RANGES_FILE, "w", encoding="utf-8") as f:
        json.dump(feature_ranges(train_data, label), f, ensure_ascii=False, indent=2)


def load_feature_ranges(model_dir) -> dict | None:
    path = Path(model_dir) / RANGES_FILE
    if not path.is_file():
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _fmt(value: float) -> str:
    return f"{value:g}".replace(".", ",")


def out_of_range(rows: pd.DataFrame, ranges: dict) -> list[list[str]]:
    """For each row, one short Spanish note per value outside what training saw."""
    notes: list[list[str]] = [[] for _ in range(len(rows))]
    for column, info in ranges.items():
        if column not in rows.columns:
            continue
        series = rows[column]
        if info["kind"] == "numeric":
            values = pd.to_numeric(series, errors="coerce")
            low, high = info["min"], info["max"]
            for i, value in enumerate(values):
                if pd.notna(value) and (value < low or value > high):
                    notes[i].append(
                        f"«{column}» = {_fmt(value)} está fuera del rango visto al "
                        f"entrenar ({_fmt(low)} a {_fmt(high)})"
                    )
        else:
            known = set(info["values"])
            for i, value in enumerate(series):
                if pd.notna(value) and str(value) not in known:
                    notes[i].append(
                        f"«{column}» = «{value}» no aparecía en los datos de entrenamiento"
                    )
    return notes
