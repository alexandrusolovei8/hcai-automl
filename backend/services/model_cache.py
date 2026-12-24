"""Loaded AutoGluon predictors, kept in memory between requests.

Keyed by model folder: each experiment has its own, so activating another
experiment loads its model instead of reusing the previous one. The cache keeps
the ``MODEL_CACHE_SIZE`` most recently used models (an ensemble can take several
hundred MB) and is safe to use from FastAPI's thread pool.
"""

import logging
import os
import threading
from collections import OrderedDict
from typing import Any, Type

from autogluon.tabular import TabularPredictor
from autogluon.timeseries import TimeSeriesPredictor

logger = logging.getLogger(__name__)

MODEL_CACHE_SIZE = max(1, int(os.getenv("MODEL_CACHE_SIZE", "4")))

model_cache: OrderedDict[str, Any] = OrderedDict()
_cache_lock = threading.Lock()
# Loads run one at a time: two requests for the same new model load it once, and
# several large models are never read into memory together. Hits do not wait.
_load_lock = threading.Lock()


def _cached(model_path: str) -> Any | None:
    with _cache_lock:
        predictor = model_cache.get(model_path)
        if predictor is not None:
            model_cache.move_to_end(model_path)
        return predictor


def _load(model_path: str, predictor_class: Type[Any]) -> Any:
    predictor = predictor_class.load(model_path)
    # Without persist() AutoGluon reads the model files again on every predict
    # call, which dominates single-row predictions and SHAP.
    if isinstance(predictor, TabularPredictor):
        try:
            predictor.persist()
        except Exception:
            logger.exception("Could not keep the models of %s in memory", model_path)
    return predictor


def load_cached_predictor(
    project_id: int,
    model_path: str,
    predictor_class: Type[TabularPredictor] | Type[TimeSeriesPredictor],
) -> Any:
    predictor = _cached(model_path)
    if predictor is not None:
        return predictor

    with _load_lock:
        predictor = _cached(model_path)  # loaded while this request waited
        if predictor is not None:
            return predictor
        predictor = _load(model_path, predictor_class)
        with _cache_lock:
            model_cache[model_path] = predictor
            while len(model_cache) > MODEL_CACHE_SIZE:
                evicted, _ = model_cache.popitem(last=False)
                logger.info("Model %s left the cache", evicted)
        return predictor


def forget_predictor(model_path: str) -> None:
    with _cache_lock:
        model_cache.pop(model_path, None)
