"""Experiments: a project keeps every training run (experimentos table).

Existing projects that were trained (or failed) get one experiment that points
to their current model folder, and ready ones get it as active experiment, so
nothing has to be retrained.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-02
"""

from collections.abc import Sequence
from datetime import datetime, timezone

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    experiments = op.create_table(
        "experimentos",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "project_id",
            sa.Integer(),
            sa.ForeignKey(
                "contexto_proyecto.id", name="fk_experimentos_project_id_contexto"
            ),
            nullable=False,
        ),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("config", sa.JSON(), nullable=False),
        sa.Column("seed", sa.Integer(), nullable=True),
        sa.Column("model_path", sa.String(), nullable=True),
        sa.Column("problem_type", sa.String(), nullable=True),
        sa.Column("best_model", sa.String(), nullable=True),
        sa.Column("main_metric", sa.JSON(), nullable=True),
        sa.Column("error_message", sa.String(), nullable=True),
        sa.Column("stage", sa.String(length=20), nullable=True),
        sa.Column("current_model", sa.String(), nullable=True),
        sa.Column("models_done", sa.Integer(), nullable=False),
        sa.Column("models_total", sa.Integer(), nullable=True),
        sa.Column("cancel_requested", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("fit_seconds", sa.Float(), nullable=True),
    )
    op.create_index("ix_experimentos_id", "experimentos", ["id"])
    op.create_index("ix_experimentos_project_id", "experimentos", ["project_id"])

    with op.batch_alter_table("contexto_proyecto") as batch:
        batch.add_column(sa.Column("active_experiment_id", sa.Integer(), nullable=True))

    _adopt_existing_models(experiments)


def _adopt_existing_models(experiments: sa.Table) -> None:
    bind = op.get_bind()
    projects = sa.table(
        "contexto_proyecto",
        sa.column("id", sa.Integer),
        sa.column("status", sa.String),
        sa.column("model_path", sa.String),
        sa.column("problem_type", sa.String),
        sa.column("error_message", sa.String),
        sa.column("active_experiment_id", sa.Integer),
    )
    rows = bind.execute(
        sa.select(
            projects.c.id,
            sa.cast(projects.c.status, sa.String),
            projects.c.model_path,
            projects.c.problem_type,
            projects.c.error_message,
        )
    ).fetchall()

    now = datetime.now(timezone.utc)
    for project_id, status, model_path, problem_type, error_message in rows:
        status = (status or "").lower()
        if status not in {"ready", "failed"}:
            continue
        ready = status == "ready" and bool(model_path)
        result = bind.execute(
            experiments.insert().values(
                project_id=project_id,
                status="ready" if ready else "failed",
                config={},
                seed=42,
                model_path=model_path if ready else None,
                problem_type=problem_type,
                error_message=None if ready else error_message,
                models_done=0,
                cancel_requested=False,
                created_at=now,
                finished_at=now,
            )
        )
        if ready:
            bind.execute(
                projects.update()
                .where(projects.c.id == project_id)
                .values(active_experiment_id=result.inserted_primary_key[0])
            )


def downgrade() -> None:
    with op.batch_alter_table("contexto_proyecto") as batch:
        batch.drop_column("active_experiment_id")
    op.drop_index("ix_experimentos_project_id", table_name="experimentos")
    op.drop_index("ix_experimentos_id", table_name="experimentos")
    op.drop_table("experimentos")
