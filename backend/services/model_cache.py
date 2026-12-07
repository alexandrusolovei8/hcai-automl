from typing import Any, Type

from autogluon.tabular import TabularPredictor
from autogluon.timeseries import TimeSeriesPredictor

model_cache: dict[int, Any] = {}


def load_cached_predictor(
    project_id: int,
    model_path: str,
    predictor_class: Type[TabularPredictor] | Type[TimeSeriesPredictor],
) -> Any:
    if project_id not in model_cache:
        model_cache[project_id] = predictor_class.load(model_path)
    return model_cache[project_id]
