"""Training configuration chosen by the user for one experiment.

Every field has a default that reproduces the original behaviour of the
platform, so an empty body trains exactly as before M2. Checks that need the
project (columns, problem type) live in ``services.automl.validate_config``.
"""

from typing import Literal, Optional

from pydantic import BaseModel, Field

Presets = Literal["medium_quality", "good_quality", "high_quality", "best_quality"]
ModelFamily = Literal["GBM", "CAT", "XGB", "RF", "XT", "NN_TORCH", "FASTAI"]

DEFAULT_SEED = 42
DEFAULT_TEST_SIZE = 0.2
MAX_PREDICTION_LENGTH = 24


class TrainingConfig(BaseModel):
    presets: Presets = "medium_quality"
    # Seconds. None: 120 for tabular data, 200 for time series.
    time_limit: Optional[int] = Field(default=None, ge=10, le=3600)
    # None: AutoGluon's default for the problem type.
    eval_metric: Optional[str] = None
    excluded_model_types: list[ModelFamily] = Field(default_factory=list)
    # Only used when the project has a single file (holdout split).
    test_size: float = Field(default=DEFAULT_TEST_SIZE, ge=0.1, le=0.5)
    seed: int = Field(default=DEFAULT_SEED, ge=0, le=2**31 - 1)
    excluded_columns: list[str] = Field(default_factory=list)
    # Time series only. None: a fifth of the shortest series, at most 24.
    prediction_length: Optional[int] = Field(
        default=None, ge=1, le=MAX_PREDICTION_LENGTH
    )
