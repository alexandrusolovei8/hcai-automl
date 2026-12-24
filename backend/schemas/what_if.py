from typing import Any, List, Literal, Optional

from pydantic import BaseModel, Field

from schemas.project import BatchPredictionRow


class InputField(BaseModel):
    """One input of the model, enough to draw a form control for it."""

    name: str
    kind: Literal["numeric", "boolean", "categorical", "text"]
    description: str = ""
    # A typical value of the training data: median, or the most common value.
    default: Any = None
    # Numeric: the range seen at training. Integer when every value was whole.
    min: Optional[float] = None
    max: Optional[float] = None
    integer: bool = False
    # Categorical: the values seen at training.
    options: List[str] = Field(default_factory=list)


class InputSchema(BaseModel):
    project_id: int
    fields: List[InputField]


class SinglePrediction(BatchPredictionRow):
    # Classification: probability of every class.
    probabilities: Optional[dict[str, float]] = None
