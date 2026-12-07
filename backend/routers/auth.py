from fastapi import APIRouter, Depends, Response, HTTPException
from db.database import get_db
from schemas import UserCreate, UserResponse, LoginRequest
import db.models as models
from sqlalchemy.orm import Session
from services import auth_utils
from services.auth_utils import get_current_user

auth_router = APIRouter()


@auth_router.post("/register-user", response_model=UserResponse)
def create_user(user: UserCreate, response: Response, db: Session = Depends(get_db)):

    existing_user = (
        db.query(models.User).filter(models.User.email == user.email).first()
    )
    if existing_user:
        raise HTTPException(status_code=400, detail="Este email ya está registrado")

    new_user = models.User(
        name=user.name,
        last_name=user.last_name,
        age=user.age,
        email=user.email,
        hashed_pwd=auth_utils.get_password(user.password),
        experience_level=user.experience_level,
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    token = auth_utils.create_access_token(
        {"sub": user.email, "exp_level": user.experience_level}
    )

    auth_utils.set_auth_cookie(response, token)

    return new_user


@auth_router.post("/login", response_model=UserResponse)
async def login(data: LoginRequest, response: Response, db: Session = Depends(get_db)):

    user = db.query(models.User).filter(models.User.email == data.email).first()
    if not user or not auth_utils.verify_password(data.password, user.hashed_pwd):
        raise HTTPException(status_code=401, detail="Email o contraseña incorrectos")

    token = auth_utils.create_access_token(
        {"sub": data.email, "exp_level": user.experience_level}
    )

    # Enviamos la cookie al navegador
    auth_utils.set_auth_cookie(response, token)

    return user


@auth_router.get("/me", response_model=UserResponse)
async def me(current_user: models.User = Depends(get_current_user)):
    return current_user


@auth_router.post("/logout")
async def logout(response: Response):
    response.delete_cookie("session_token")
    return {"message": "Sesión cerrada"}
