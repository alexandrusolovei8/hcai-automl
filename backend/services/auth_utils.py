import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Cookie, Depends, Header, HTTPException, Response, status
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from db import models
from db.database import get_db
from services.api_tokens import user_for_token

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.getenv("JWT_SECRET_KEY")

if not SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY no está configurada en el archivo .env")

ALGORITHM = "HS256"
# Send the session cookie over HTTPS only. Must be true anywhere but localhost.
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").strip().lower() in {
    "1",
    "true",
    "yes",
}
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
        secure=COOKIE_SECURE,
        max_age=3600,
    )


def _credentials_exception() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciales Inválidas"
    )


async def get_current_user(
    session_token: str | None = Cookie(default=None),
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    """User of the request: a personal API token (``Authorization: Bearer``)
    for scripts and the MCP server, otherwise the browser's session cookie."""
    if authorization:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            raise _credentials_exception()
        user = user_for_token(db, token.strip())
        if user is None:
            raise _credentials_exception()
        return user
    return await get_session_user(session_token, db)


async def get_session_user(
    session_token: str | None = Cookie(default=None), db: Session = Depends(get_db)
):
    """User of the browser session only. Token management uses it, so a
    leaked API token cannot create more tokens or revoke the owner's ones."""
    credentials_exception = _credentials_exception()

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
