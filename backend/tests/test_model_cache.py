"""Bounded in-memory cache of loaded predictors."""

import threading
import time
from unittest import mock

import pytest

from services import model_cache


class FakePredictor:
    loads: list[str] = []

    def __init__(self, path):
        self.path = path

    @classmethod
    def load(cls, path):
        cls.loads.append(path)
        time.sleep(0.01)
        return cls(path)


@pytest.fixture(autouse=True)
def clean_cache():
    FakePredictor.loads = []
    model_cache.model_cache.clear()
    yield
    model_cache.model_cache.clear()


def load(path):
    return model_cache.load_cached_predictor(1, path, FakePredictor)


def test_least_recently_used_model_leaves_first():
    with mock.patch.object(model_cache, "MODEL_CACHE_SIZE", 2):
        load("a"), load("b")
        load("a")  # "b" is now the oldest
        load("c")
        assert list(model_cache.model_cache) == ["a", "c"]
        load("a")
    assert FakePredictor.loads == ["a", "b", "c"]


def test_simultaneous_requests_load_a_model_once():
    threads = [threading.Thread(target=load, args=("a",)) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert FakePredictor.loads == ["a"]


def test_forgotten_model_is_loaded_again():
    load("a")
    model_cache.forget_predictor("a")
    model_cache.forget_predictor("never-loaded")
    load("a")
    assert FakePredictor.loads == ["a", "a"]
