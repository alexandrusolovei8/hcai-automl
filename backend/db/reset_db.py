import sys
import os

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from db.database import engine
from db import models

print("Eliminando tablas...")
models.Base.metadata.drop_all(bind=engine)
print("Tablas eliminadas.")

print("Creando tablas nuevas...")
models.Base.metadata.create_all(bind=engine)
print("Tablas creadas correctamente.")
