"""Store why the last training failed: contexto_proyecto.error_message.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-02
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("contexto_proyecto") as batch:
        batch.add_column(sa.Column("error_message", sa.String(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("contexto_proyecto") as batch:
        batch.drop_column("error_message")
