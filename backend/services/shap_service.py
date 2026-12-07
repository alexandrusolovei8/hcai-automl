from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import shap
from autogluon.tabular import TabularPredictor

from db.models import ProjectContext


def _load_shap_background(project: ProjectContext, predictor: TabularPredictor):
    sample_path = Path(project.model_path) / "train_sample.csv"
    background_df = pd.read_csv(sample_path)

    if predictor.label in background_df.columns:
        background_df = background_df.drop(columns=[predictor.label])

    return shap.sample(background_df, 50)


def _build_shap_input(
    row_data: dict[str, Any], background_sample: pd.DataFrame
) -> pd.DataFrame:
    return pd.DataFrame([{k: row_data.get(k) for k in background_sample.columns}])


def _get_explained_class(
    predictor: TabularPredictor,
    row_df: pd.DataFrame,
) -> tuple[Any | None, int | None]:
    if predictor.problem_type not in ["binary", "multiclass"]:
        return None, None

    predicted_class = predictor.predict(row_df).iloc[0]
    class_labels = list(predictor.class_labels)
    return predicted_class, class_labels.index(predicted_class)


def _build_shap_predict_fn(
    predictor: TabularPredictor,
    background_sample: pd.DataFrame,
    class_index: int | None,
):
    def predict_fn(x):
        temp_df = pd.DataFrame(x, columns=background_sample.columns)

        if predictor.problem_type in ["binary", "multiclass"]:
            return predictor.predict_proba(temp_df).iloc[:, class_index].values
        return predictor.predict(temp_df).values

    return predict_fn


def _normalize_shap_values(shap_values, class_index: int | None):
    if isinstance(shap_values, list):
        return shap_values[class_index or 0]
    if isinstance(shap_values, np.ndarray) and shap_values.ndim == 3:
        return shap_values[:, :, class_index or 0]
    return shap_values


def _format_shap_explanations(
    row_df: pd.DataFrame, shap_values
) -> list[dict[str, Any]]:
    feature_names = row_df.columns.tolist()
    shap_contributions = shap_values[0].tolist()
    original_values = row_df.iloc[0].tolist()

    explanations = []
    for feat, val, shap_val in zip(feature_names, original_values, shap_contributions):
        clean_value = val.item() if hasattr(val, "item") else val
        explanations.append(
            {
                "feature": feat,
                "original_value": clean_value,
                "contribution": float(shap_val),
            }
        )

    explanations.sort(key=lambda x: abs(x["contribution"]), reverse=True)
    return explanations


def _select_shap_base_value(
    expected_value,
    problem_type: str,
    class_index: int | None,
):
    if isinstance(expected_value, (list, np.ndarray)):
        if isinstance(expected_value, np.ndarray) and expected_value.ndim == 0:
            return expected_value.item()
        return expected_value[class_index or 0]
    return expected_value


def explain_tabular_prediction(
    project: ProjectContext,
    predictor: TabularPredictor,
    row_data: dict[str, Any],
) -> dict[str, Any]:
    background_sample = _load_shap_background(project, predictor)
    row_df = _build_shap_input(row_data, background_sample)
    explained_class, class_index = _get_explained_class(predictor, row_df)

    explainer = shap.KernelExplainer(
        _build_shap_predict_fn(predictor, background_sample, class_index),
        background_sample,
    )
    shap_values = _normalize_shap_values(explainer.shap_values(row_df), class_index)
    b_value = _select_shap_base_value(
        explainer.expected_value, predictor.problem_type, class_index
    )

    return {
        "base_value": float(b_value),
        "explained_class": str(explained_class) if explained_class is not None else None,
        "explanations": _format_shap_explanations(row_df, shap_values),
    }
