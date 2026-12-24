from typing import List, Optional

from pydantic import BaseModel

from schemas.dictionary import DataDictionaryCreate
from schemas.enums import CriticalityEnum


class SampleDatasetSummary(BaseModel):
    key: str
    title: str
    summary: str
    icon: str
    problem_type: str
    rows: int
    # What the example is good for showing, e.g. a fairness audit.
    highlight: str


class SampleDatasetLoaded(BaseModel):
    """Everything the project form needs, already filled in."""

    key: str
    file_path: str
    name: str
    scope: str
    criticality: CriticalityEnum
    problem_type: str
    columns: List[DataDictionaryCreate]
    # Suggested training time, so the example finishes quickly.
    time_limit: Optional[int] = None
