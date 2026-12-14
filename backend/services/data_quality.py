"""Data-quality checks shown right after a dataset is loaded (no database, no model).

``profile_dataset`` looks at the rows once and returns per-column numbers plus a
list of warnings. Each warning says what was found, why it matters and what to
do, in Spanish, because it goes straight to the UI. Thresholds are module
constants so tests and the docs can name them.
"""

from __future__ import annotations

import re

import pandas as pd

NULL_WARNING = 0.05  # warn from 5 % empty values in a column
NULL_SEVERE = 0.5  # past this, suggest dropping the column
MINORITY_WARNING = 0.2  # a class under 20 % of the rows is a minority
RARE_CATEGORY = 0.05  # a category under 5 % of the rows is rare
MAX_CATEGORIES = 50  # more distinct values than this is free text, not a category
OUTLIER_IQR = 3.0  # "far out" in Tukey's sense: beyond 3 × IQR from the quartiles
OUTLIER_WARNING = 0.01  # warn when more than 1 % of the values are far out
MIN_ROWS_FOR_STATS = 20  # below this, proportions are noise

_ID_NAME = re.compile(r"(^|[_\s-])(id|uuid|code|codigo|identificador)$|^id[_\s-]", re.I)


def _pct(fraction: float) -> str:
    return f"{fraction * 100:.0f} %".replace(".", ",")


def _is_classification(series: pd.Series, problem_type: str | None) -> bool:
    if problem_type in ("binary", "multiclass", "classification"):
        return True
    if problem_type in ("regression", "time_series"):
        return False
    # Unknown: a numeric target with many values is a regression.
    return not (pd.api.types.is_numeric_dtype(series) and series.nunique() > 20)


def _is_categorical(series: pd.Series) -> bool:
    return (
        isinstance(series.dtype, pd.CategoricalDtype)
        or pd.api.types.is_object_dtype(series)
        or pd.api.types.is_string_dtype(series)
        or pd.api.types.is_bool_dtype(series)
    )


def _warning(code, column, severity, title, message, action) -> dict:
    return {
        "code": code,
        "column": column,
        "severity": severity,
        "title": title,
        "message": message,
        "action": action,
    }


def _null_warning(name: str, fraction: float) -> dict:
    severe = fraction >= NULL_SEVERE
    return _warning(
        "nulls",
        name,
        "warning" if severe else "info",
        f"Valores vacíos en «{name}»",
        f"El {_pct(fraction)} de las filas no tiene valor en esta columna.",
        (
            "Faltan más de la mitad de los valores: considera excluirla del entrenamiento."
            if severe
            else "AutoGluon rellena los vacíos por su cuenta. Si faltan por un motivo "
            "(por ejemplo, «no aplica»), es mejor rellenarlos tú con ese valor."
        ),
    )


def _likely_id(series: pd.Series, rows: int) -> bool:
    if rows < MIN_ROWS_FOR_STATS or pd.api.types.is_float_dtype(series):
        return False
    unique_ratio = series.nunique(dropna=True) / rows
    if _ID_NAME.search(str(series.name)) and unique_ratio > 0.95:
        return True
    # Every row different: a text key, or a whole-number counter.
    return unique_ratio == 1.0 and (
        _is_categorical(series) or pd.api.types.is_integer_dtype(series)
    )


def _outlier_fraction(series: pd.Series) -> float:
    values = pd.to_numeric(series, errors="coerce").dropna()
    if len(values) < MIN_ROWS_FOR_STATS or values.nunique() <= 2:
        return 0.0
    q1, q3 = values.quantile(0.25), values.quantile(0.75)
    iqr = q3 - q1
    if iqr == 0:
        return 0.0
    far = (values < q1 - OUTLIER_IQR * iqr) | (values > q3 + OUTLIER_IQR * iqr)
    return float(far.mean())


def _rare_categories(series: pd.Series) -> list[str]:
    counts = series.dropna().astype(str).value_counts(normalize=True)
    if len(counts) < 2 or len(counts) > MAX_CATEGORIES:
        return []
    return [str(value) for value, share in counts.items() if share < RARE_CATEGORY]


def _imbalance_warning(target: pd.Series) -> dict | None:
    shares = target.dropna().astype(str).value_counts(normalize=True)
    if len(shares) < 2:
        return None
    minority, share = shares.index[-1], float(shares.iloc[-1])
    if share >= MINORITY_WARNING:
        return None
    return _warning(
        "imbalance",
        str(target.name),
        "warning",
        "Clases desbalanceadas",
        f"La clase «{minority}» solo aparece en el {_pct(share)} de las filas "
        f"(la más frecuente, «{shares.index[0]}», en el {_pct(float(shares.iloc[0]))}).",
        "La exactitud puede engañar: un modelo que nunca predice la clase minoritaria "
        f"ya acierta un {_pct(1 - share)}. Mira el AUC ROC, el F1 o la exactitud "
        "balanceada, y la matriz de confusión.",
    )


def profile_dataset(
    df: pd.DataFrame,
    target: str | None = None,
    problem_type: str | None = None,
    skip_columns: tuple[str, ...] = (),
) -> dict:
    """Per-column numbers and the warnings worth showing for ``df``.

    ``skip_columns`` are columns the user already marked (time, ID): they get
    numbers but no warnings.
    """
    rows = len(df)
    columns = []
    warnings = []
    if target is not None and target not in df.columns:
        target = None

    for name in df.columns:
        series = df[name]
        nulls = int(series.isna().sum())
        null_fraction = nulls / rows if rows else 0.0
        categorical = _is_categorical(series)
        columns.append(
            {
                "name": str(name),
                "kind": "categorical" if categorical else "numeric",
                "nulls": nulls,
                "null_fraction": round(null_fraction, 4),
                "unique": int(series.nunique(dropna=True)),
            }
        )
        if name in skip_columns or rows < MIN_ROWS_FOR_STATS:
            continue

        if null_fraction >= NULL_WARNING:
            warnings.append(_null_warning(str(name), null_fraction))

        if name == target:
            if _is_classification(series, problem_type):
                imbalance = _imbalance_warning(series)
                if imbalance:
                    warnings.append(imbalance)
            continue

        if _likely_id(series, rows):
            # Tabular training only drops excluded columns (ID marks are for
            # time series), so for tabular data the advice is to exclude it.
            how = (
                "Si identifica cada serie, márcala como columna ID; si no, exclúyela."
                if problem_type == "time_series"
                else "Exclúyela del entrenamiento."
            )
            warnings.append(
                _warning(
                    "likely_id",
                    str(name),
                    "warning",
                    f"«{name}» parece un identificador",
                    "Casi todas las filas tienen un valor distinto en esta columna.",
                    "Un identificador no ayuda a predecir y puede hacer que el modelo "
                    f"memorice filas. {how}",
                )
            )
            continue

        if categorical:
            rare = _rare_categories(series)
            if rare:
                shown = ", ".join(f"«{value}»" for value in rare[:3])
                more = f" y {len(rare) - 3} más" if len(rare) > 3 else ""
                warnings.append(
                    _warning(
                        "rare_categories",
                        str(name),
                        "info",
                        f"Categorías poco frecuentes en «{name}»",
                        f"{shown}{more} aparecen en menos del "
                        f"{_pct(RARE_CATEGORY)} de las filas.",
                        "El modelo apenas verá ejemplos de ellas, así que sus predicciones "
                        "para esos casos serán menos fiables. Si tiene sentido, agrúpalas "
                        "en «otros».",
                    )
                )
        else:
            far = _outlier_fraction(series)
            if far > OUTLIER_WARNING:
                warnings.append(
                    _warning(
                        "outliers",
                        str(name),
                        "info",
                        f"Valores extremos en «{name}»",
                        f"El {_pct(far)} de los valores está muy lejos del resto.",
                        "Comprueba que no son errores de captura (unidades, ceros de "
                        "relleno como -999). Si son reales, puedes dejarlos: los "
                        "modelos de árboles los toleran bien.",
                    )
                )

    return {
        "rows": rows,
        "columns": columns,
        "warnings": warnings,
        "too_small": rows < MIN_ROWS_FOR_STATS,
    }


def confirm_likely_ids(report: dict, full_column) -> dict:
    """Re-check "likely ID" warnings of a sampled report on the whole column.

    A share of distinct values is not stable under sampling: a feature with
    60,000 distinct values in 177,000 rows can be all-distinct in a sample of
    20,000. ``full_column(name)`` returns the whole column.
    """
    kept = []
    for warning in report["warnings"]:
        if warning["code"] == "likely_id" and warning["column"] is not None:
            series = full_column(warning["column"])
            if not _likely_id(series, len(series)):
                continue
        kept.append(warning)
    return {**report, "warnings": kept}
