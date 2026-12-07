import io
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from db.database import get_db
from db.models import ProjectContext
from db.models import User
from services.dataset_training import run_autogluon_training
from services.auth_utils import get_current_user
from services.dataset_loader import (
    get_openml_columns,
    load_dataframe_by_type,
    load_from_openml,
)
from schemas import (
    ProjectConfigurationResponse,
    ProjectCreate,
    TrainingStartResponse,
    TrainingStatusResponse,
    ColumnUploadResponse,
    OpenMLColumnsResponse,
    ProjectStatus,
)
import db.models as models
import uuid
import os
from pathlib import Path

project_router = APIRouter()

# Defino la carpeta donde se guardarán los datasets subidos por los usuarios
BASE_DIR = Path(__file__).resolve().parent.parent
USER_DATASETS_DIR = BASE_DIR / "user_datasets"


# Endpoint para iniciar el entrenamiento de un proyecto
@project_router.post("/{project_id}/train", response_model=TrainingStartResponse)
async def start_training(
    project_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):

    project = db.query(ProjectContext).filter(ProjectContext.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")

    background_tasks.add_task(run_autogluon_training, project_id)

    return {
        "message": "Entrenamiento iniciado",
        "project_id": project_id,
        "status": project.status,
    }


@project_router.get("/{project_id}/status", response_model=TrainingStatusResponse)
def get_training_status(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = db.query(ProjectContext).filter(ProjectContext.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")

    return {
        "project_id": project.id,
        "status": project.status,
        "problem_type": project.problem_type,
    }


# Endpoint para obtener las columnas de un dataset subido por el usuario
@project_router.post("/get-columns", response_model=ColumnUploadResponse)
async def get_columns_from_dataset(file: UploadFile = File(...)):
    extension = os.path.splitext(file.filename)[1]
    # Genero un nombre único para el archivo para evitar colisiones entre usuarios
    filename = f"{uuid.uuid4()}{extension}"
    USER_DATASETS_DIR.mkdir(parents=True, exist_ok=True)  # Creo la carpeta si no existe
    path = USER_DATASETS_DIR / filename
    with open(path, "wb") as f:
        f.write(await file.read())

    try:
        df = load_dataframe_by_type(str(path))
    except Exception as e:
        raise HTTPException(
            status_code=400, detail=f"Error al leer el archivo: {str(e)}"
        )

    return {"columns": df.columns.tolist(), "file_path": str(path)}


# Endpoint para obtener las columnas de un dataset de OpenML
@project_router.get("/get-columns-openml", response_model=OpenMLColumnsResponse)
def get_columns_from_openml(task_id: int):
    try:
        return get_openml_columns(task_id)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error al leer OpenML: {str(e)}")


# Endpoint para descargar el dataset de test de un proyecto de OpenML
@project_router.get("/openml-test")
def download_openml_test(task_id: int):
    try:
        _, _, X_test, _, _ = load_from_openml(task_id)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error al leer OpenML: {str(e)}")

    csv_buffer = io.StringIO()  # Buffer para almacenar el CSV en memoria
    X_test.to_csv(csv_buffer, index=False)
    csv_bytes = csv_buffer.getvalue().encode("utf-8")

    filename = f"openml_{task_id}_test.csv"
    headers = {
        "Content-Disposition": f"attachment; filename={filename}"
    }  # Cabecera para forzar la descarga del archivo
    return StreamingResponse(iter([csv_bytes]), media_type="text/csv", headers=headers)


# Endpoint para guardar la configuración del proyecto en la base de datos
@project_router.post("/save-configuration", response_model=ProjectConfigurationResponse)
def create_project_configuration(
    config_data: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # TODO: asociar proyectos a current_user cuando ProjectContext tenga user_id.

    db_context = models.ProjectContext(
        name=config_data.name,
        scope=config_data.scope,
        criticality=config_data.criticality,
        problem_type=config_data.problem_type,
        file_path=config_data.file_path,
        test_file_path=config_data.test_file_path,
        openml_task_id=config_data.openml_task_id,
        dataset_description=config_data.dataset_description,
        status=ProjectStatus.PENDING,
    )

    db.add(db_context)
    db.flush()

    try:
        dictionary_entries = []
        for col in config_data.columns:
            new_entry = models.DataDictionary(
                project_id=db_context.id,
                column_name=col.column_name,
                user_description=col.user_description,
                is_target=col.is_target,
                is_time_column=col.is_time_column,
                is_id_column=col.is_id_column,
            )
            dictionary_entries.append(new_entry)

        db.add_all(dictionary_entries)
        db.commit()

        return {
            "status": db_context.status,
            "project_id": db_context.id,
            "columns_saved": len(dictionary_entries),
            "message": "Proyecto configurado exitosamente",
        }

    except Exception as e:
        db.rollback()
        raise e
