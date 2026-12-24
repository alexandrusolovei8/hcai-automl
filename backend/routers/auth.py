from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

import db.models as models
from db.database import get_db
from schemas import ExperienceLevelUpdate, LoginRequest, UserCreate, UserResponse
from schemas.api_token import ApiTokenCreate, ApiTokenCreated, ApiTokenResponse
from services import api_tokens, auth_utils
from services.auth_utils import get_current_user, get_session_user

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
        experience_level=user.experience_level.value,
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    token = auth_utils.create_access_token(
        {"sub": user.email, "exp_level": user.experience_level.value}
    )

    auth_utils.set_auth_cookie(response, token)

    return new_user


@auth_router.post("/login", response_model=UserResponse)
def login(data: LoginRequest, response: Response, db: Session = Depends(get_db)):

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


# Switch how much the interface explains. Browser session only: it also renews
# the cookie, whose token carries the level.
@auth_router.patch("/me", response_model=UserResponse)
def update_experience_level(
    data: ExperienceLevelUpdate,
    response: Response,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_session_user),
):
    current_user.experience_level = data.experience_level.value
    db.commit()
    db.refresh(current_user)
    token = auth_utils.create_access_token(
        {"sub": current_user.email, "exp_level": current_user.experience_level}
    )
    auth_utils.set_auth_cookie(response, token)
    return current_user


@auth_router.post("/logout")
async def logout(response: Response):
    response.delete_cookie(
        "session_token",
        httponly=True,
        samesite="lax",
        secure=auth_utils.COOKIE_SECURE,
    )
    return {"message": "Sesión cerrada"}


# Personal API tokens (for scripts and the MCP server). Managed only from the
# browser session: a token cannot create, list or revoke tokens.
@auth_router.post("/tokens", response_model=ApiTokenCreated, status_code=201)
def create_api_token(
    data: ApiTokenCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_session_user),
):
    try:
        row, token = api_tokens.create_token(db, current_user.id, data.name)
    except api_tokens.TooManyTokensError:
        raise HTTPException(
            status_code=400,
            detail=f"Ya tienes {api_tokens.MAX_ACTIVE_TOKENS} tokens activos. Revoca alguno antes de crear otro.",
        )
    return ApiTokenCreated(
        **ApiTokenResponse.model_validate(row).model_dump(), token=token
    )


@auth_router.get("/tokens", response_model=list[ApiTokenResponse])
def list_api_tokens(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_session_user),
):
    return api_tokens.active_tokens(db, current_user.id)


@auth_router.delete("/tokens/{token_id}", status_code=204)
def revoke_api_token(
    token_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_session_user),
):
    if not api_tokens.revoke_token(db, current_user.id, token_id):
        raise HTTPException(status_code=404, detail="Token no encontrado")
