from typing import Literal, Optional

from pydantic import BaseModel, Field


class DataQualityRequest(BaseModel):
    """Which dataset to check: a file name returned by /get-columns, or an OpenML task."""

    file_path: Optional[str] = None
    openml_task_id: Optional[int] = None
    target: Optional[str] = None
    problem_type: Optional[str] = None
    skip_columns: list[str] = Field(default_factory=list)


class ColumnProfile(BaseModel):
    name: str
    kind: Literal["numeric", "categorical"]
    nulls: int
    null_fraction: float
    unique: int


class DataQualityWarning(BaseModel):
    code: Literal["nulls", "imbalance", "rare_categories", "outliers", "likely_id"]
    column: Optional[str]
    severity: Literal["info", "warning"]
    title: str
    message: str
    action: str


class DataQualityReport(BaseModel):
    rows: int
    # Set when the numbers come from a random sample of ``rows``.
    sampled_rows: Optional[int] = None
    columns: list[ColumnProfile]
    warnings: list[DataQualityWarning]
    too_small: bool


class GroupRow(BaseModel):
    group: str
    train_rows: int
    train_share: float
    test_rows: int
    test_share: float
    metric: Optional[float]
    selection_rate: Optional[float]
    true_positive_rate: Optional[float]
    positives: Optional[int] = None
    small: bool
    worst: bool


class GroupReport(BaseModel):
    column: str
    metric: Literal["accuracy", "mae"]
    higher_is_better: bool
    positive_class: Optional[str]
    groups: list[GroupRow]
    demographic_parity_difference: Optional[float]
    equal_opportunity_difference: Optional[float]


class GroupAnalysis(BaseModel):
    available: list[str]
    suggested: list[str]
    high_criticality: bool
    report: Optional[GroupReport]
