"""Projects belong to a user: contexto_proyecto.user_id.

Rows that existed before have no owner (NULL) and are hidden from everyone until
``python db/assign_orphan_projects.py <email>`` assigns them.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-02
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("contexto_proyecto") as batch:
        batch.add_column(sa.Column("user_id", sa.Integer(), nullable=True))
        batch.create_foreign_key(
            "fk_contexto_proyecto_user_id_usuarios", "usuarios", ["user_id"], ["id"]
        )
        batch.create_index("ix_contexto_proyecto_user_id", ["user_id"])


def downgrade() -> None:
    with op.batch_alter_table("contexto_proyecto") as batch:
        batch.drop_index("ix_contexto_proyecto_user_id")
        # Dropping the column also drops its foreign key, whatever its name.
        batch.drop_column("user_id")
