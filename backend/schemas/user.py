from pydantic import BaseModel

from schemas.enums import ExperienceLevelEnum


class UserBase(BaseModel):
    name: str
    last_name: str
    age: int
    email: str
    experience_level: str


class UserCreate(UserBase):
    experience_level: ExperienceLevelEnum
    password: str


class ExperienceLevelUpdate(BaseModel):
    experience_level: ExperienceLevelEnum


class UserResponse(UserBase):
    id: int

    class Config:
        from_attributes = True


class LoginRequest(BaseModel):
    email: str
    password: str
