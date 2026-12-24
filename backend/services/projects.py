"""Delete a whole project: database rows, trained models and uploaded files."""

import logging
import shutil
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from db.models import DataDictionary, Experiment, ProjectContext
from services import dataset_training, uploads
from services.experiments import RUNNING, forget_model

logger = logging.getLogger(__name__)


def _is_inside(path: Path, folder: Path) -> bool:
    try:
        return folder.resolve() in path.resolve().parents
    except OSError:
        return False


def _unshared_dataset_files(db: Session, project: ProjectContext) -> list[Path]:
    """The project's uploads that no other project uses and that live in its
    owner's folder. Paths stored by old versions elsewhere are left alone."""
    owner_dir = uploads.USER_DATASETS_DIR / f"user_{project.user_id}"
    files = []
    for stored in {project.file_path, project.test_file_path} - {None, ""}:
        shared = (
            db.query(ProjectContext.id)
            .filter(
                ProjectContext.id != project.id,
                or_(
                    ProjectContext.file_path == stored,
                    ProjectContext.test_file_path == stored,
                ),
            )
            .first()
        )
        if shared is None and _is_inside(Path(stored), owner_dir):
            files.append(Path(stored))
    return files


def delete_project(db: Session, project: ProjectContext) -> None:
    """Remove ``project`` (already checked to belong to the caller).

    The database goes first: if a file cannot be deleted afterwards, the worst
    case is an orphan file, never a project that points to missing files.
    """
    experiments = db.query(Experiment).filter(Experiment.project_id == project.id).all()
    if any(experiment.status in RUNNING for experiment in experiments):
        raise HTTPException(
            status_code=409,
            detail="Cancela el entrenamiento en marcha antes de borrar el proyecto.",
        )

    project_id = project.id
    models_dir = dataset_training.project_models_dir(project_id)
    model_paths = {e.model_path for e in experiments} | {project.model_path}
    dataset_files = _unshared_dataset_files(db, project)

    db.query(DataDictionary).filter(DataDictionary.project_id == project_id).delete()
    db.query(Experiment).filter(Experiment.project_id == project_id).delete()
    db.delete(project)
    db.commit()

    for model_path in model_paths - {None, ""}:
        forget_model(model_path)
    shutil.rmtree(models_dir, ignore_errors=True)
    for path in dataset_files:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            logger.exception("Could not delete %s of project %s", path, project_id)
