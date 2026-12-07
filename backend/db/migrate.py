"""Bring the database schema up to date with Alembic (backend/migrations).

The app calls ``upgrade_database`` at startup. Databases created before Alembic
(tables made by ``create_all``, no ``alembic_version`` table) are stamped at the
revision their columns match first, so existing data is kept and only the
missing changes run.
"""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect
from sqlalchemy.engine import Engine

BACKEND_DIR = Path(__file__).resolve().parent.parent


def alembic_config() -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    return config


def _legacy_revision(engine: Engine) -> str | None:
    """Revision matching a pre-Alembic database, or None for a new/managed one."""
    inspector = inspect(engine)
    if inspector.has_table("alembic_version") or not inspector.has_table(
        "contexto_proyecto"
    ):
        return None

    columns = {c["name"] for c in inspector.get_columns("contexto_proyecto")}
    if "error_message" in columns:
        return "0003"
    if "user_id" in columns:  # added by the pre-Alembic startup patch
        return "0002"
    return "0001"


def upgrade_database(engine: Engine) -> None:
    config = alembic_config()
    legacy = _legacy_revision(engine)

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        if legacy:
            command.stamp(config, legacy)
        command.upgrade(config, "head")
