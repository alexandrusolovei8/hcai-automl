"""Alembic environment.

The connection comes from ``config.attributes["connection"]`` when the app or the
tests run migrations (db/migrate.py), otherwise from the app's engine, which reads
DATABASE_URL. ``target_metadata`` is the app's models, for ``--autogenerate``.
"""

from alembic import context

import db.models  # noqa: F401  (registers every table on Base.metadata)
from db.database import Base

config = context.config
target_metadata = Base.metadata


def _run(connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        render_as_batch=True,  # SQLite (tests) needs batch mode to alter tables
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connection = config.attributes.get("connection")
    if connection is not None:
        _run(connection)
        return

    from db.database import engine

    with engine.connect() as connection:
        _run(connection)


if context.is_offline_mode():
    raise RuntimeError("Offline (SQL script) migrations are not supported.")

run_migrations_online()
