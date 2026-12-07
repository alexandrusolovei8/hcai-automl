from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from db.database import get_db
from db.models import Glossary, User
from schemas.project import GlossaryResponse
from services.auth_utils import get_current_user

glossary_router = APIRouter()


@glossary_router.get("", response_model=List[GlossaryResponse])
async def get_glossary(
    expert_level: str = Query(..., description="Niveles permitidos: Bajo, Medio, Alto"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    terms = db.query(Glossary).filter(Glossary.expert_level == expert_level).all()
    return terms
