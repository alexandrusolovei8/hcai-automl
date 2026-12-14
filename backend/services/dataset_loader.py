import os
import re

import numpy as np
import openml
import pandas as pd

from services.errors import UserFacingError
from services.openml_metadata import get_openml_columns  # noqa: F401 (re-export)


# Used by routers/prediction.py (/ready-models) to list dataset attributes.
def _normalize_openml_description(description: str) -> str:
    # Eliminar asteriscos
    return re.sub(r"\*{1,2}", "", description)


# Función para extraer descripciones de atributos de la sección "Attribute Information" de la descripción del dataset en OpenML
def _extract_attribute_descriptions(description: str) -> dict[str, str]:

    if not description:
        return {}

    normalized = _normalize_openml_description(description)
    match = re.search(r"attribute\s+information", normalized, re.IGNORECASE)
    if not match:
        return {}

    section = normalized[match.end() :]
    pattern = re.compile(
        r"\b\d+\.\s*([A-Za-z0-9_\-]+)\s+(.+?)(?=\s+\d+\.|$)",
        re.IGNORECASE | re.DOTALL,
    )

    ignored_titles = {
        "missing",
        "attribute values",
        "class distribution",
        "attribute #",
        "number of instances with missing values",
    }

    attributes: dict[str, str] = {}

    for name, details in pattern.findall(section):
        cleaned = " ".join(details.split()).strip(" .;:")
        if not cleaned:
            continue

        lower_name = name.strip().lower()
        lower_details = cleaned.lower()

        # Saltamos los títulos ignorados o los que son solo números
        if lower_name.isdigit() or lower_name in ignored_titles:
            continue
        if any(title in lower_details for title in ignored_titles):
            continue

        # Si sobrevive a los filtros, lo guardamos
        attributes[name] = cleaned

    return attributes


# Rows read from a CSV to check that it parses when only its columns are needed.
COLUMN_CHECK_ROWS = 100


def _is_csv(path: str) -> bool:
    return os.path.splitext(path)[1].lower() == ".csv"


def load_column_names(path: str) -> list[str]:
    """Column names of a dataset without loading all of it.

    A CSV is read up to ``COLUMN_CHECK_ROWS`` rows: enough to reject a file
    that does not parse, and a 300 MB upload no longer needs ~1 GB of memory
    just to show its columns. Other formats are small and read whole.
    """
    if _is_csv(path):
        return pd.read_csv(path, nrows=COLUMN_CHECK_ROWS).columns.tolist()
    return load_dataframe_by_type(path).columns.tolist()


def count_csv_rows(path: str) -> int:
    """Data rows (records) of a CSV, counted by the same parser that reads it.

    Physical lines are not records: a quoted text field can span lines. Only
    the first column is kept, in chunks, so memory stays small.
    """
    return sum(
        len(chunk) for chunk in pd.read_csv(path, usecols=[0], chunksize=200_000)
    )


def load_full_column(path: str, column: str) -> pd.Series:
    """One whole column of a dataset, for checks a sample cannot answer."""
    if _is_csv(path):
        return pd.read_csv(path, usecols=[column])[column]
    return load_dataframe_by_type(path)[column]


def load_dataframe_sample(
    path: str, max_rows: int, seed: int = 0
) -> tuple[pd.DataFrame, int]:
    """A seeded random sample of at most ``max_rows`` rows, and the total rows.

    Only CSV files are sampled while reading (the rows left out are never
    parsed); other formats are loaded whole and then sampled.
    """
    if not _is_csv(path):
        df = load_dataframe_by_type(path)
        total = len(df)
        if total > max_rows:
            df = df.sample(n=max_rows, random_state=seed).sort_index()
        return df, total

    total = count_csv_rows(path)
    if total <= max_rows:
        return pd.read_csv(path), total

    rng = np.random.default_rng(seed)
    keep = rng.choice(total, size=max_rows, replace=False)
    skip = np.ones(total, dtype=bool)
    skip[keep] = False
    # File line 0 is the header; data row i is file line i + 1.
    skip_lines = set((np.flatnonzero(skip) + 1).tolist())
    return pd.read_csv(path, skiprows=skip_lines), total


def load_dataframe_by_type(path: str) -> pd.DataFrame:
    _, extension = os.path.splitext(path)
    extension = extension.lower()

    if extension == ".csv":
        df = pd.read_csv(path)
    elif extension == ".json":
        df = pd.read_json(path)
    elif extension == ".xml":
        df = pd.read_xml(path)
    elif extension == ".arff":
        from scipy.io import arff

        data, _ = arff.loadarff(path)
        df = pd.DataFrame(data)
        for col in df.columns:
            # Si el archivo .arff tiene columnas de tipo string se carga como bytes
            if df[col].dtype == "object":
                try:
                    df[col] = df[col].str.decode("utf-8")
                except (AttributeError, UnicodeDecodeError):
                    pass
    else:
        raise UserFacingError(
            f"Formato no soportado: {extension}. Usa CSV, JSON, XML o ARFF."
        )

    return df


def load_from_openml(task_id: int):
    """
    Load exact train/test partitions defined by an OpenML task.

    Returns:
        X_train (pd.DataFrame): Training features.
        y_train (pd.Series): Training labels.
        X_test (pd.DataFrame): Test features.
        y_test (pd.Series): Test labels.
        label (str): Name of the target column.
    """
    task = openml.tasks.get_task(task_id)
    dataset = task.get_dataset()

    X, y, _, _ = dataset.get_data(
        dataset_format="dataframe",
        target=dataset.default_target_attribute,
    )

    train_idx, test_idx = task.get_train_test_split_indices(repeat=0, fold=0, sample=0)

    X_train = X.iloc[train_idx].reset_index(drop=True)
    y_train = y.iloc[train_idx].reset_index(drop=True)
    X_test = X.iloc[test_idx].reset_index(drop=True)
    y_test = y.iloc[test_idx].reset_index(drop=True)

    label = dataset.default_target_attribute
    return X_train, y_train, X_test, y_test, label
