import db.models as models
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from db.database import engine, get_db
from routers.dataset import project_router
from routers.prediction import prediction_router
from routers.auth import auth_router
from routers.glossary import glossary_router

models.Base.metadata.create_all(bind=engine)
app = FastAPI()

# Conectamos con Angular
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:4200"],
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
