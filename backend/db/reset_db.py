"""Delete every table and recreate the schema from the migrations. Local use only."""

import os
import sys

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy import text  # noqa: E402

from db import models  # noqa: E402
from db.database import SessionLocal, engine  # noqa: E402
from db.migrate import upgrade_database  # noqa: E402
from db.seed import seed_glossary  # noqa: E402

print("Eliminando tablas...")
models.Base.metadata.drop_all(bind=engine)
with engine.begin() as connection:
    connection.execute(text("DROP TABLE IF EXISTS alembic_version"))
    if engine.dialect.name == "postgresql":
        connection.execute(text("DROP TYPE IF EXISTS projectstatus"))
print("Tablas eliminadas.")

print("Creando tablas con las migraciones...")
upgrade_database(engine)
with SessionLocal() as db:
    seed_glossary(db)
print("Tablas creadas correctamente.")
