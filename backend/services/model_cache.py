from typing import Any, Type

from autogluon.tabular import TabularPredictor
from autogluon.timeseries import TimeSeriesPredictor

# Keyed by model folder: each experiment has its own, so activating another
# experiment loads its model instead of reusing the previous one.
model_cache: dict[str, Any] = {}


def load_cached_predictor(
    project_id: int,
    model_path: str,
    predictor_class: Type[TabularPredictor] | Type[TimeSeriesPredictor],
) -> Any:
    if model_path not in model_cache:
        model_cache[model_path] = predictor_class.load(model_path)
    return model_cache[model_path]


def forget_predictor(model_path: str) -> None:
    model_cache.pop(model_path, None)
