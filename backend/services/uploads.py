"""Safe handling of dataset files uploaded by users.

- Only known tabular formats are accepted (``ALLOWED_EXTENSIONS``).
- Files are streamed to disk in chunks and rejected with 413 past ``MAX_UPLOAD_MB``.
- Each user's files live in their own folder, ``user_datasets/user_<id>/``.
- The client only ever sees the bare file name (``<uuid>.csv``). When it sends that
  name back (``/save-configuration``), ``resolve_user_dataset`` turns it into a path
  inside the caller's own folder, so a request can never point the server at another
  user's file or at any other file on disk.
"""

import logging
import os
import re
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile

from db.models import User

logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent.parent
USER_DATASETS_DIR = BASE_DIR / "user_datasets"

ALLOWED_EXTENSIONS = {".csv", ".json", ".xml", ".arff"}
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "500"))
_CHUNK_SIZE = 1024 * 1024
_STORED_NAME = re.compile(r"^[0-9a-f]{32}\.(csv|json|xml|arff)$")

INVALID_DATASET_REF = "El archivo del dataset no es válido. Vuelve a subirlo."


def max_upload_bytes() -> int:
    return MAX_UPLOAD_MB * 1024 * 1024


def user_datasets_dir(user: User) -> Path:
    return USER_DATASETS_DIR / f"user_{user.id}"


def upload_extension(filename: str | None) -> str:
    extension = os.path.splitext(filename or "")[1].lower()
    if extension not in ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(e.lstrip(".").upper() for e in ALLOWED_EXTENSIONS))
        raise HTTPException(
            status_code=400,
            detail=f"Formato no admitido. Sube un archivo {allowed}.",
        )
    return extension


def save_upload(file: UploadFile, dest_dir: Path) -> Path:
    """Stream ``file`` into ``dest_dir`` under a random name; 400/413 on bad input.

    Synchronous on purpose: call it from plain ``def`` endpoints, which FastAPI
    runs in its thread pool, so a large upload never blocks the event loop.
    """
    extension = upload_extension(file.filename)
    dest_dir.mkdir(parents=True, exist_ok=True)
    path = dest_dir / f"{uuid.uuid4().hex}{extension}"
    limit = max_upload_bytes()
    written = 0

    try:
        with open(path, "wb") as out:
            while chunk := file.file.read(_CHUNK_SIZE):
                written += len(chunk)
                if written > limit:
                    raise HTTPException(
                        status_code=413,
                        detail=(
                            f"El archivo supera el tamaño máximo de {MAX_UPLOAD_MB} MB."
                        ),
                    )
                out.write(chunk)
    except BaseException:
        path.unlink(missing_ok=True)
        raise

    if written == 0:
        path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="El archivo está vacío.")

    return path


def resolve_user_dataset(user: User, stored_name: str) -> str:
    """Map a file name returned by ``/get-columns`` to the caller's own file."""
    if not stored_name or not _STORED_NAME.fullmatch(stored_name):
        raise HTTPException(status_code=400, detail=INVALID_DATASET_REF)

    path = user_datasets_dir(user) / stored_name
    if not path.is_file():
        raise HTTPException(status_code=400, detail=INVALID_DATASET_REF)

    return str(path)
