from pydantic import BaseModel


class UserBase(BaseModel):
    name: str
    last_name: str
    age: int
    email: str
    experience_level: str


class UserCreate(UserBase):
    password: str


class UserResponse(UserBase):
    id: int

    class Config:
        from_attributes = True


class LoginRequest(BaseModel):
    email: str
    password: str
