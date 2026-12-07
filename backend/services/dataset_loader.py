import os
import re

import pandas as pd
import openml
from schemas.project import OpenMLColumnsResponse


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
        raise ValueError(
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


def get_openml_columns(task_id: int) -> OpenMLColumnsResponse:

    task = openml.tasks.get_task(task_id)
    try:
        # Intenatmos obtener solo los metadatos
        dataset = openml.datasets.get_dataset(
            task.dataset_id,
            download_data=False,
            download_features_meta_data=True,
        )
    except Exception:
        dataset = task.get_dataset()

    X, _, _, _ = dataset.get_data(
        dataset_format="dataframe",
        target=dataset.default_target_attribute,
    )
    label = dataset.default_target_attribute
    columns = X.columns.tolist()
    if label not in columns:
        columns.append(label)

    # Extraemos las descripciones oficiales de las variables
    descriptions: dict[str, str | None] = {}
    for feature in dataset.features.values():
        if feature.name in columns:
            description = getattr(feature, "description", None)
            if isinstance(description, str):
                description = description.strip() or None
            descriptions[feature.name] = description

    # Obtenemos la descripción general del dataset porque en ocasiones la gente incluye en esta sección información sobre los diferentes atributos
    dataset_description = getattr(dataset, "description", None)
    if isinstance(dataset_description, str):
        dataset_description = dataset_description.strip() or None

    attribute_descriptions: dict[str, str] = {}
    if dataset_description:
        attribute_descriptions = _extract_attribute_descriptions(dataset_description)
        temp = {}
        for key, value in attribute_descriptions.items():
            temp[key.lower()] = value
        attribute_descriptions = temp

    columns_info = []
    for column in columns:
        # Primero buscamos la descripción oficial de OpenML
        description = descriptions.get(column)
        # Si no hay descripción oficial, intentamos buscar una descripción en la sección general del dataset
        if not description and attribute_descriptions:
            description = attribute_descriptions.get(column.lower())
        columns_info.append({"name": column, "description": description})

    return OpenMLColumnsResponse(
        columns=columns,
        label_column=label,
        columns_info=columns_info,
        dataset_description=dataset_description,
    )
