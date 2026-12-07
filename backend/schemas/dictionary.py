from pydantic import BaseModel


class DataDictionaryCreate(BaseModel):
    column_name: str
    user_description: str = ""
    is_target: bool = False
    is_time_column: bool = False
    is_id_column: bool = False


class DataDictionaryResponse(BaseModel):
    id: int
    column_name: str
    user_description: str
    is_target: bool
    is_time_column: bool
    is_id_column: bool

    class Config:
        from_attributes = True
