import os
from pathlib import Path
from dotenv import load_dotenv
from fastapi import Cookie, Depends, Response, HTTPException, status
from jose import JWTError, jwt
from datetime import datetime, timedelta, timezone
from passlib.context import CryptContext
from sqlalchemy.orm import Session
from db import models
from db.database import get_db

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.getenv("JWT_SECRET_KEY")

if not SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY no está configurada en el archivo .env")

ALGORITHM = "HS256"
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def get_password(password: str):
    return pwd_context.hash(password)


# Verificamos si la pwd del usuario coincide con la hashed pwd (guardada en BD)
def verify_password(user_password: str, db_password: str):
    return pwd_context.verify(user_password, db_password)


def create_access_token(data: dict):
    data_to_encode = data.copy()
    expiration = datetime.now(timezone.utc) + timedelta(minutes=60)
    data_to_encode.update({"exp": expiration})
    return jwt.encode(data_to_encode, SECRET_KEY, algorithm=ALGORITHM)


def set_auth_cookie(response: Response, token: str):

    response.set_cookie(
        key="session_token",
        value=token,
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=3600,
    )


async def get_current_user(
    session_token: str | None = Cookie(default=None), db: Session = Depends(get_db)
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciales Inválidas"
    )

    if not session_token:
        raise credentials_exception

    try:
        decoded_data = jwt.decode(session_token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = decoded_data.get("sub")
        if email is None:
            raise credentials_exception

    except JWTError:
        raise credentials_exception

    user = db.query(models.User).filter(models.User.email == email).first()
    if user is None:
        raise credentials_exception
    return user
