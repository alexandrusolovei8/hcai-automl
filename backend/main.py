import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from db.database import SessionLocal, engine
from db.migrate import upgrade_database
from db.seed import seed_glossary
from routers.auth import auth_router
from routers.dataset import project_router
from routers.glossary import glossary_router
from routers.prediction import prediction_router
from services.dataset_training import recover_interrupted_trainings

# Tables are managed by Alembic (backend/migrations); create_all is only for tests.
upgrade_database(engine)
with SessionLocal() as db:
    seed_glossary(db)
# Background trainings die with the process: mark the ones left running as failed.
recover_interrupted_trainings()
app = FastAPI()


def cors_origins() -> list[str]:
    """Browser origins allowed to call the API with cookies (comma-separated)."""
    raw = os.getenv("CORS_ORIGINS", "http://localhost:4200")
    return [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]


# Conectamos con Angular
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(project_router, prefix="/dataset", tags=["Training"])
app.include_router(prediction_router, prefix="/datasets", tags=["Prediction"])
app.include_router(auth_router, prefix="/auth", tags=["Authentication"])
app.include_router(glossary_router, prefix="/glossary", tags=["Glossary"])


@app.get("/")
def home():
    return "Hola desde el backend!"
