"""Ownership checks for projects.

Every endpoint that receives a ``project_id`` must load the project through
``get_owned_project`` (FastAPI dependency) or ``get_user_project`` so that a user
can only see and use their own projects. A project that belongs to someone else
answers 404, the same as one that does not exist, so ids of other users'
projects are not revealed.
"""

from fastapi import Depends, HTTPException
from sqlalchemy.orm import Session

from db.database import get_db
from db.models import ProjectContext, User
from services.auth_utils import get_current_user

PROJECT_NOT_FOUND = "Proyecto no encontrado"


def get_user_project(
    db: Session,
    project_id: int,
    user: User,
    *,
    detail: str = PROJECT_NOT_FOUND,
) -> ProjectContext:
    project = (
        db.query(ProjectContext)
        .filter(ProjectContext.id == project_id, ProjectContext.user_id == user.id)
        .first()
    )
    if project is None:
        raise HTTPException(status_code=404, detail=detail)
    return project


def get_owned_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectContext:
    return get_user_project(db, project_id, current_user)


def require_model(
    project: ProjectContext, *, detail: str = "Proyecto o modelo no encontrado"
) -> ProjectContext:
    if not project.model_path:
        raise HTTPException(status_code=404, detail=detail)
    return project
