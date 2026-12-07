"""Group analysis and fairness metrics on the test set (no database).

At training time ``snapshot_groups`` keeps, for every column that can split the
rows into a handful of groups, its value on each *test* row, next to the true
and predicted target. Columns the user excluded from training are kept too: a
model trained without "sexo" can still treat men and women differently, and the
only way to see it is to group its test predictions by "sexo".

``group_report`` then answers "how does the model do for each group of column
X?" from that file alone, so the user can pick sensitive columns after training.
All the numbers come from the test split: train is only used to say how much of
each group the model saw.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np
import pandas as pd

GROUPS_FILE = "test_groups.csv"
GROUPS_META_FILE = "groups.json"

MAX_GROUPS = 12  # more distinct values than this is not a "group" column
NUMERIC_BINS = 4  # numeric columns are split into quartiles of the training data
MIN_GROUP_ROWS = 10  # smaller groups are shown but never called "worst"

TRUE_COL = "__y_true__"
PRED_COL = "__y_pred__"

# Names that usually hold protected attributes (Spanish and English).
_SENSITIVE_NAME = re.compile(
    r"sex|gen(d|e)r|g[eé]nero|edad|age|ra(za|ce)|etni|ethnic|nacionalidad|nation|"
    r"religi|estado.?civil|marital|discapacidad|disab|pa[ií]s|country|origen|origin",
    re.IGNORECASE,
)


# ---------------------------------------------------------------------------
# Fairness metrics (binary classification). Inputs are aligned arrays.
# ---------------------------------------------------------------------------


def selection_rates(y_pred, groups, positive) -> dict[str, float]:
    """Share of each group that the model puts in the positive class."""
    frame = pd.DataFrame({"pred": np.asarray(y_pred) == positive, "group": groups})
    return {str(g): float(v) for g, v in frame.groupby("group")["pred"].mean().items()}


def true_positive_rates(
    y_true, y_pred, groups, positive, min_positives: int = 1
) -> dict[str, float]:
    """Per group, the share of real positives the model finds. Groups with fewer
    than ``min_positives`` real positives are left out: with none the rate is
    undefined, with one or two it is 0 % or 100 % by chance."""
    frame = pd.DataFrame(
        {
            "true": np.asarray(y_true) == positive,
            "pred": np.asarray(y_pred) == positive,
            "group": groups,
        }
    )
    positives = frame[frame["true"]].groupby("group")["pred"]
    counts = positives.size()
    return {
        str(g): float(v)
        for g, v in positives.mean().items()
        if counts[g] >= min_positives
    }


def _spread(rates: dict[str, float]) -> float | None:
    return float(max(rates.values()) - min(rates.values())) if len(rates) > 1 else None


def demographic_parity_difference(y_pred, groups, positive) -> float | None:
    """Largest gap in selection rate between two groups (0 = parity)."""
    return _spread(selection_rates(y_pred, groups, positive))


def equal_opportunity_difference(
    y_true, y_pred, groups, positive, min_positives: int = 1
) -> float | None:
    """Largest gap in true-positive rate between two groups (0 = equal opportunity)."""
    return _spread(true_positive_rates(y_true, y_pred, groups, positive, min_positives))


# ---------------------------------------------------------------------------
# Snapshot at training time
# ---------------------------------------------------------------------------


def _bin_edges(train_values: pd.Series) -> list[float] | None:
    values = pd.to_numeric(train_values, errors="coerce").dropna()
    if values.nunique() <= MAX_GROUPS:
        return None
    edges = np.unique(values.quantile(np.linspace(0, 1, NUMERIC_BINS + 1)).to_numpy())
    return [float(e) for e in edges] if len(edges) > 2 else None


def _fmt(value: float) -> str:
    return f"{value:g}".replace(".", ",")


def _apply_bins(values: pd.Series, edges: list[float]) -> pd.Series:
    labels = [f"{_fmt(lo)} – {_fmt(hi)}" for lo, hi in zip(edges[:-1], edges[1:])]
    inner = edges[1:-1]  # values outside the training range go to the end bins
    codes = np.digitize(pd.to_numeric(values, errors="coerce"), inner, right=True)
    out = pd.Series([labels[c] for c in codes], index=values.index, dtype=object)
    return out.where(values.notna(), None)


def label_text(value) -> str | None:
    """One text form per label, whatever the dtype it was read with: 1, 1.0 and
    "1" all become "1". Train, test, predictions and the positive class go
    through it, so a test file read as float still matches an int model."""
    if value is None or (not isinstance(value, str) and pd.isna(value)):
        return None
    if isinstance(value, (bool, np.bool_)):
        return str(bool(value))
    if isinstance(value, (float, np.floating)) and float(value).is_integer():
        return str(int(value))
    return str(value)


def _as_text(series: pd.Series) -> pd.Series:
    return series.astype(object).map(label_text)


OTHERS = "otros"


def _group_values(train_col: pd.Series, test_col: pd.Series, sensitive: bool):
    """Test values as group labels, the train counts per label and the bins used.
    A likely-sensitive text column with too many values (e.g. 40 countries)
    keeps its most frequent values and puts the rest in "otros" instead of
    disappearing from the analysis."""
    if pd.api.types.is_numeric_dtype(train_col) and not pd.api.types.is_bool_dtype(
        train_col
    ):
        edges = _bin_edges(train_col)
        if edges is not None:
            return _apply_bins(test_col, edges), _apply_bins(train_col, edges), edges
    train_text, test_text = _as_text(train_col), _as_text(test_col)
    if train_text.nunique(dropna=True) > MAX_GROUPS:
        if not sensitive:
            return None, None, None
        top = set(train_text.value_counts().index[: MAX_GROUPS - 1])

        def keep(values: pd.Series) -> pd.Series:
            return values.where(values.isna() | values.isin(top), OTHERS)

        return keep(test_text), keep(train_text), None
    return test_text, train_text, None


def snapshot_groups(
    train_data: pd.DataFrame,
    test_data: pd.DataFrame,
    label: str,
    y_pred,
    save_path: str | Path,
) -> list[str]:
    """Write the group columns of the test rows plus true and predicted target.

    ``train_data`` / ``test_data`` must still have every column, excluded ones
    included. Returns the columns kept.
    """
    path = Path(save_path)
    y_pred = pd.Series(np.asarray(y_pred), index=test_data.index)
    # Rows without a true value cannot be scored (the metrics skip them too).
    known = test_data[label].notna()
    test_data, y_pred = test_data[known], y_pred[known]
    frame = pd.DataFrame(index=test_data.index)
    meta = {"columns": {}, "suggested": []}
    for column in test_data.columns:
        if column == label or column not in train_data.columns:
            continue
        sensitive = bool(_SENSITIVE_NAME.search(str(column)))
        test_values, train_values, edges = _group_values(
            train_data[column], test_data[column], sensitive
        )
        if test_values is None:
            continue
        frame[column] = test_values
        meta["columns"][str(column)] = {
            "train_counts": {
                str(k): int(v) for k, v in train_values.value_counts().items()
            },
            "bins": edges,
        }
        if sensitive:
            meta["suggested"].append(str(column))
    frame[TRUE_COL] = _as_text(test_data[label]).to_numpy()
    frame[PRED_COL] = _as_text(y_pred).to_numpy()
    frame.to_csv(path / GROUPS_FILE, index=False)
    with open(path / GROUPS_META_FILE, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    return list(meta["columns"])


# ---------------------------------------------------------------------------
# Report on demand
# ---------------------------------------------------------------------------


def load_groups(model_dir: str | Path) -> tuple[pd.DataFrame, dict] | None:
    path = Path(model_dir)
    if not (path / GROUPS_FILE).is_file() or not (path / GROUPS_META_FILE).is_file():
        return None
    with open(path / GROUPS_META_FILE, encoding="utf-8") as f:
        meta = json.load(f)
    frame = pd.read_csv(path / GROUPS_FILE, dtype=str, keep_default_na=False)
    return frame, meta


def _metric(problem_type: str, y_true: pd.Series, y_pred: pd.Series):
    if problem_type == "regression":
        t = pd.to_numeric(y_true, errors="coerce")
        p = pd.to_numeric(y_pred, errors="coerce")
        ok = t.notna() & p.notna()
        return float((t[ok] - p[ok]).abs().mean()) if ok.any() else None
    return float((y_true == y_pred).mean()) if len(y_true) else None


def group_report(
    frame: pd.DataFrame,
    meta: dict,
    column: str,
    problem_type: str,
    positive_class: str | None = None,
) -> dict:
    """Per group of ``column``: rows in train and test, the metric on test and,
    for binary classification, selection and true-positive rates. The worst
    group (lowest accuracy, highest error) is marked among groups with at least
    ``MIN_GROUP_ROWS`` test rows."""
    if column not in meta["columns"]:
        raise KeyError(column)
    regression = problem_type == "regression"
    values = frame[column].replace("", "(vacío)")
    train_counts = meta["columns"][column]["train_counts"]
    train_total = sum(train_counts.values()) or 1
    test_total = len(frame) or 1
    y_true, y_pred = frame[TRUE_COL], frame[PRED_COL]
    positive_class = label_text(positive_class)
    binary = problem_type == "binary" and positive_class is not None

    selection = selection_rates(y_pred, values, positive_class) if binary else {}
    tpr = true_positive_rates(y_true, y_pred, values, positive_class) if binary else {}
    real_positives = (y_true == positive_class) if binary else None

    groups = []
    for group in sorted(set(values) | set(train_counts), key=str):
        mask = values == group
        test_rows = int(mask.sum())
        groups.append(
            {
                "group": str(group),
                "train_rows": int(train_counts.get(group, 0)),
                "train_share": train_counts.get(group, 0) / train_total,
                "test_rows": test_rows,
                "test_share": test_rows / test_total,
                "metric": _metric(problem_type, y_true[mask], y_pred[mask])
                if test_rows
                else None,
                "selection_rate": selection.get(str(group)),
                "true_positive_rate": tpr.get(str(group)),
                "positives": int((real_positives & mask).sum()) if binary else None,
                "small": test_rows < MIN_GROUP_ROWS,
                "worst": False,
            }
        )

    scored = [g for g in groups if not g["small"] and g["metric"] is not None]
    if len(scored) > 1:
        pick = max if regression else min
        worst = pick(scored, key=lambda g: g["metric"])
        others = [g["metric"] for g in scored if g is not worst]
        if worst["metric"] != pick(others):
            worst["worst"] = True

    reliable = values.isin([g["group"] for g in groups if not g["small"]])
    return {
        "column": column,
        "metric": "mae" if regression else "accuracy",
        "higher_is_better": not regression,
        "positive_class": positive_class if binary else None,
        "groups": groups,
        "demographic_parity_difference": demographic_parity_difference(
            y_pred[reliable], values[reliable], positive_class
        )
        if binary
        else None,
        "equal_opportunity_difference": equal_opportunity_difference(
            y_true[reliable],
            y_pred[reliable],
            values[reliable],
            positive_class,
            min_positives=MIN_GROUP_ROWS,
        )
        if binary
        else None,
    }
