"""Initial schema: the tables of the defended thesis version (v1.0-tfg).

Databases created before Alembic by ``create_all`` already have these tables;
db/migrate.py stamps them at this revision instead of running it.

Revision ID: 0001
Revises:
Create Date: 2026-12-02
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

project_status = sa.Enum("PENDING", "TRAINING", "READY", "FAILED", name="projectstatus")


def upgrade() -> None:
    op.create_table(
        "usuarios",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String()),
        sa.Column("last_name", sa.String()),
        sa.Column("age", sa.Integer()),
        sa.Column("email", sa.String()),
        sa.Column("hashed_pwd", sa.String()),
        sa.Column("experience_level", sa.String()),
    )
    op.create_index("ix_usuarios_id", "usuarios", ["id"])
    op.create_index("ix_usuarios_name", "usuarios", ["name"])
    op.create_index("ix_usuarios_last_name", "usuarios", ["last_name"])
    op.create_index("ix_usuarios_email", "usuarios", ["email"], unique=True)

    op.create_table(
        "glosario",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("term", sa.String()),
        sa.Column("definition", sa.String()),
        sa.Column("expert_level", sa.String()),
    )
    op.create_index("ix_glosario_id", "glosario", ["id"])

    op.create_table(
        "contexto_proyecto",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String()),
        sa.Column("scope", sa.String()),
        sa.Column("criticality", sa.String()),
        sa.Column("file_path", sa.String()),
        sa.Column("test_file_path", sa.String(), nullable=True),
        sa.Column("openml_task_id", sa.Integer(), nullable=True),
        sa.Column("dataset_description", sa.String(), nullable=True),
        sa.Column("status", project_status),
        sa.Column("model_path", sa.String(), nullable=True),
        sa.Column("problem_type", sa.String(), nullable=True),
    )
    op.create_index("ix_contexto_proyecto_id", "contexto_proyecto", ["id"])
    op.create_index("ix_contexto_proyecto_name", "contexto_proyecto", ["name"])

    op.create_table(
        "diccionario_datos",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("project_id", sa.Integer(), sa.ForeignKey("contexto_proyecto.id")),
        sa.Column("column_name", sa.String()),
        sa.Column("user_description", sa.String()),
        sa.Column("is_target", sa.Boolean()),
        sa.Column("is_time_column", sa.Boolean()),
        sa.Column("is_id_column", sa.Boolean()),
    )
    op.create_index("ix_diccionario_datos_id", "diccionario_datos", ["id"])


def downgrade() -> None:
    op.drop_table("diccionario_datos")
    op.drop_table("contexto_proyecto")
    op.drop_table("glosario")
    op.drop_table("usuarios")
    project_status.drop(op.get_bind(), checkfirst=True)
