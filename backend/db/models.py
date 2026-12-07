from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
)
from sqlalchemy import Enum as SAEnum

from db.database import Base
from schemas import ProjectStatus


class User(Base):
    __tablename__ = "usuarios"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    last_name = Column(String, index=True)
    age = Column(Integer)
    email = Column(String, unique=True, index=True)
    hashed_pwd = Column(String)
    experience_level = Column(String)


class Glossary(Base):
    __tablename__ = "glosario"

    id = Column(Integer, primary_key=True, index=True)
    term = Column(String)
    definition = Column(String)
    expert_level = Column(String)


class ProjectContext(Base):
    __tablename__ = "contexto_proyecto"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    scope = Column(String)
    criticality = Column(String)
    file_path = Column(String)
    test_file_path = Column(String, nullable=True)
    openml_task_id = Column(Integer, nullable=True)
    dataset_description = Column(String, nullable=True)
    status = Column(SAEnum(ProjectStatus), default=ProjectStatus.PENDING)
    model_path = Column(String, nullable=True)
    problem_type = Column(String, nullable=True)
    # Owner of the project. Nullable only so rows created before ownership
    # existed survive the migration (0002); see db/assign_orphan_projects.py.
    user_id = Column(Integer, ForeignKey("usuarios.id"), nullable=True, index=True)
    # Why the last training failed, written for the user (see services/errors.py).
    error_message = Column(String, nullable=True)
    # Experiment whose model answers predictions. model_path and problem_type
    # above are copied from it, so prediction code only reads the project.
    active_experiment_id = Column(Integer, nullable=True)


class DataDictionary(Base):
    __tablename__ = "diccionario_datos"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("contexto_proyecto.id"))
    column_name = Column(String)
    user_description = Column(String)
    is_target = Column(Boolean, default=False)
    is_time_column = Column(Boolean, default=False)
    is_id_column = Column(Boolean, default=False)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Experiment(Base):
    """One training run of a project with one configuration.

    A project (dataset + column roles) has many experiments. The model, its
    metrics.json, leaderboard.json and config.json live in ``model_path``.
    """

    __tablename__ = "experimentos"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(
        Integer, ForeignKey("contexto_proyecto.id"), nullable=False, index=True
    )
    # pending, training, ready, failed, cancelled (see schemas.ExperimentStatus)
    status = Column(String(20), nullable=False, default="pending")
    config = Column(JSON, nullable=False, default=dict)
    seed = Column(Integer, nullable=True)
    model_path = Column(String, nullable=True)
    problem_type = Column(String, nullable=True)
    best_model = Column(String, nullable=True)
    # {"metric": "roc_auc", "value": 0.91}: shown in lists without reading files.
    main_metric = Column(JSON, nullable=True)
    error_message = Column(String, nullable=True)
    # Progress, polled by the UI while training.
    stage = Column(String(20), nullable=True)
    current_model = Column(String, nullable=True)
    models_done = Column(Integer, nullable=False, default=0)
    models_total = Column(Integer, nullable=True)
    cancel_requested = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)
    started_at = Column(DateTime(timezone=True), nullable=True)
    finished_at = Column(DateTime(timezone=True), nullable=True)
    fit_seconds = Column(Float, nullable=True)


class ApiToken(Base):
    """Personal access token for scripts and the MCP server.

    Only the SHA-256 of the token is stored; the token itself is shown once.
    """

    __tablename__ = "tokens_api"

    id = Column(Integer, primary_key=True)
    user_id = Column(
        Integer,
        ForeignKey("usuarios.id", name="fk_tokens_api_user_id_usuarios"),
        nullable=False,
        index=True,
    )
    name = Column(String(80), nullable=False)
    # First characters of the token, so the user can tell tokens apart.
    prefix = Column(String(16), nullable=False)
    token_hash = Column(String(64), nullable=False, unique=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_utcnow)
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
