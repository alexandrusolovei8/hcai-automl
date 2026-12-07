"""Alembic migrations: up and down on an empty database, the result matches the
models, and databases created before Alembic are upgraded without losing data."""

import os
import sys
import tempfile
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key")
os.environ.setdefault("DATABASE_URL", "sqlite://")

from alembic import command  # noqa: E402
from alembic.autogenerate import compare_metadata  # noqa: E402
from alembic.migration import MigrationContext  # noqa: E402
from sqlalchemy import create_engine, inspect, text  # noqa: E402

import db.models  # noqa: E402, F401
from db.database import Base  # noqa: E402
from db.migrate import alembic_config, upgrade_database  # noqa: E402

HEAD = "0005"


class MigrationTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.engine = create_engine(f"sqlite:///{Path(tmp.name) / 'test.db'}")
        self.addCleanup(self.engine.dispose)

    def run_command(self, fn, revision):
        config = alembic_config()
        with self.engine.begin() as connection:
            config.attributes["connection"] = connection
            fn(config, revision)

    def columns(self, table):
        return {c["name"] for c in inspect(self.engine).get_columns(table)}

    def version(self):
        with self.engine.connect() as connection:
            return connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one()

    def test_upgrade_matches_models_and_downgrade_removes_everything(self):
        upgrade_database(self.engine)

        with self.engine.connect() as connection:
            context = MigrationContext.configure(
                connection, opts={"compare_type": True}
            )
            self.assertEqual(compare_metadata(context, Base.metadata), [])

        self.run_command(command.downgrade, "base")
        self.assertEqual(inspect(self.engine).get_table_names(), ["alembic_version"])

    def test_legacy_database_is_stamped_and_upgraded_keeping_rows(self):
        # A database made by create_all before Alembic: v1.0 tables, no version table.
        self.run_command(command.upgrade, "0001")
        with self.engine.begin() as connection:
            connection.execute(text("DROP TABLE alembic_version"))
            connection.execute(
                text(
                    "INSERT INTO contexto_proyecto (name, status) "
                    "VALUES ('old project', 'READY')"
                )
            )

        upgrade_database(self.engine)

        self.assertTrue(
            {"user_id", "error_message"} <= self.columns("contexto_proyecto")
        )
        self.assertEqual(self.version(), HEAD)
        with self.engine.connect() as connection:
            name = connection.execute(
                text("SELECT name FROM contexto_proyecto")
            ).scalar_one()
        self.assertEqual(name, "old project")

    def test_legacy_database_with_owner_column_skips_that_migration(self):
        # Databases patched by the pre-Alembic startup code already have user_id.
        self.run_command(command.upgrade, "0002")
        with self.engine.begin() as connection:
            connection.execute(text("DROP TABLE alembic_version"))

        upgrade_database(self.engine)

        self.assertIn("error_message", self.columns("contexto_proyecto"))
        self.assertEqual(self.version(), HEAD)

    def test_trained_projects_become_their_first_experiment(self):
        self.run_command(command.upgrade, "0003")
        with self.engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO contexto_proyecto (id, name, status, model_path, "
                    "problem_type) VALUES "
                    "(1, 'trained', 'READY', 'user_models/project_1', 'binary'), "
                    "(2, 'broken', 'FAILED', NULL, NULL), "
                    "(3, 'new', 'PENDING', NULL, NULL)"
                )
            )
            connection.execute(
                text("UPDATE contexto_proyecto SET error_message = 'x' WHERE id = 2")
            )

        self.run_command(command.upgrade, "0004")

        with self.engine.connect() as connection:
            experiments = connection.execute(
                text(
                    "SELECT project_id, status, model_path, error_message "
                    "FROM experimentos ORDER BY project_id"
                )
            ).fetchall()
            active = dict(
                connection.execute(
                    text("SELECT id, active_experiment_id FROM contexto_proyecto")
                ).fetchall()
            )
        self.assertEqual(
            [tuple(row) for row in experiments],
            [
                (1, "ready", "user_models/project_1", None),
                (2, "failed", None, "x"),
            ],
        )
        self.assertIsNotNone(active[1])
        self.assertIsNone(active[2])
        self.assertIsNone(active[3])

    def test_upgrade_is_idempotent(self):
        upgrade_database(self.engine)
        upgrade_database(self.engine)
        self.assertEqual(self.version(), HEAD)


if __name__ == "__main__":
    unittest.main()
