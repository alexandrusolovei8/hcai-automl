from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from db.database import get_db
from db.models import Glossary, User
from schemas.enums import ExperienceLevelEnum
from schemas.project import GlossaryResponse
from services.auth_utils import get_current_user

glossary_router = APIRouter()


@glossary_router.get("", response_model=List[GlossaryResponse])
def get_glossary(
    expert_level: Optional[ExperienceLevelEnum] = Query(
        default=None,
        description="Bajo, Medio o Alto. Sin valor: el nivel del usuario.",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    level = expert_level.value if expert_level else current_user.experience_level
    return (
        db.query(Glossary)
        .filter(Glossary.expert_level == level)
        .order_by(Glossary.term)
        .all()
    )
