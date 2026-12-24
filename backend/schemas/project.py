from datetime import datetime
from typing import Any, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

from schemas.dictionary import DataDictionaryCreate
from schemas.enums import CriticalityEnum, ExperimentStatus, ProjectStatus


class ProjectBase(BaseModel):
    name: str
    scope: str
    criticality: CriticalityEnum


# What the form offers plus AutoGluon's own names.
RequestedProblemType = Literal[
    "classification", "binary", "multiclass", "regression", "time_series"
]


class ProjectCreate(ProjectBase):
    name: str = Field(max_length=120)
    problem_type: Optional[RequestedProblemType] = None
    file_path: str
    test_file_path: Optional[str] = None
    openml_task_id: Optional[int] = None
    dataset_description: Optional[str] = None
    columns: List[DataDictionaryCreate]

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("El nombre del proyecto no puede estar vacío")
        return value.strip()


class DatasetAttributeItem(BaseModel):
    name: str
    description: str


class ProjectReadyResponse(BaseModel):
    id: int
    name: str
    status: ProjectStatus
    criticality: CriticalityEnum
    problem_type: Optional[str] = None
    openml_task_id: Optional[int] = None
    dataset_description: Optional[str] = None
    dataset_attributes: Optional[List[DatasetAttributeItem]] = None

    class Config:
        from_attributes = True


class ColumnUploadResponse(BaseModel):
    columns: List[str]
    file_path: str


class OpenMLColumnInfo(BaseModel):
    name: str
    description: Optional[str] = None


class OpenMLColumnsResponse(BaseModel):
    columns: List[str]
    label_column: str
    columns_info: List[OpenMLColumnInfo]
    dataset_description: Optional[str] = None


class ProjectConfigurationResponse(BaseModel):
    status: str
    project_id: int
    columns_saved: int
    message: str


class TrainingStartResponse(BaseModel):
    message: str
    project_id: int
    experiment_id: int
    status: ExperimentStatus


class TrainingProgress(BaseModel):
    """Where a running experiment is. stage: preprocessing, fitting,
    ensembling or metrics; models_total is AutoGluon's plan (approximate)."""

    stage: Optional[str] = None
    current_model: Optional[str] = None
    models_done: int = 0
    models_total: Optional[int] = None
    elapsed_seconds: Optional[float] = None
    time_limit: Optional[int] = None
    cancel_requested: bool = False


class TrainingStatusResponse(BaseModel):
    """Status of the project's latest experiment."""

    project_id: int
    experiment_id: Optional[int] = None
    status: ExperimentStatus
    problem_type: Optional[str] = None
    error_message: Optional[str] = None
    progress: Optional[TrainingProgress] = None


class ExperimentSummary(BaseModel):
    id: int
    project_id: int
    status: ExperimentStatus
    config: dict[str, Any]
    seed: Optional[int] = None
    problem_type: Optional[str] = None
    best_model: Optional[str] = None
    main_metric: Optional[dict[str, Any]] = None
    error_message: Optional[str] = None
    created_at: datetime
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    fit_seconds: Optional[float] = None
    is_active: bool = False


class ExperimentDetail(ExperimentSummary):
    metrics: Optional[dict[str, Any]] = None
    # Every model AutoGluon trained, in AutoGluon's order (validation score).
    leaderboard: Optional[List[dict[str, Any]]] = None
    feature_importance: Optional[dict[str, float]] = None
    # Seconds the chosen model needed to predict the whole test set.
    prediction_seconds: Optional[float] = None


class ProjectOverview(BaseModel):
    id: int
    name: str
    status: ProjectStatus
    problem_type: Optional[str] = None
    criticality: Optional[str] = None
    openml_task_id: Optional[int] = None
    active_experiment_id: Optional[int] = None
    # A second file was uploaded as the test set (no holdout split).
    has_test_file: bool = False
    experiments: int
    ready_experiments: int


class ActiveTraining(BaseModel):
    """A training of the user that is queued or running now."""

    project_id: int
    project_name: str
    experiment_id: int
    status: ExperimentStatus


class PredictionResponse(BaseModel):
    project_id: int
    prediction: str


class GlossaryResponse(BaseModel):
    term: str
    definition: str

    class Config:
        from_attributes = True


class BatchPredictionRow(BaseModel):
    row_id: int
    prediction: str
    original_data: dict
    # Classification: probability of the predicted class.
    confidence: Optional[float] = None
    low_confidence: bool = False
    # Time series: 80 % band (quantiles 0.1 and 0.9).
    lower: Optional[float] = None
    upper: Optional[float] = None
    # Values the model never saw at training (extrapolation).
    out_of_range: List[str] = Field(default_factory=list)


class BatchPredictionResponse(BaseModel):
    project_id: int
    total_rows: int
    predictions: List[BatchPredictionRow]
