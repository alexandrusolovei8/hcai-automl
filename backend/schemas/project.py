from pydantic import BaseModel
from typing import List, Optional
from schemas.enums import CriticalityEnum, ProjectStatus
from schemas.dictionary import DataDictionaryCreate


class ProjectBase(BaseModel):
    name: str
    scope: str
    criticality: CriticalityEnum


class ProjectCreate(ProjectBase):
    problem_type: Optional[str] = None
    file_path: str
    test_file_path: Optional[str] = None
    openml_task_id: Optional[int] = None
    dataset_description: Optional[str] = None
    columns: List[DataDictionaryCreate]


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
    status: ProjectStatus


class TrainingStatusResponse(BaseModel):
    project_id: int
    status: ProjectStatus
    problem_type: Optional[str] = None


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


class BatchPredictionResponse(BaseModel):
    project_id: int
    total_rows: int
    predictions: List[BatchPredictionRow]
