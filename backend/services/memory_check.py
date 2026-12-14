"""Refuse a training run that cannot fit in memory before it starts.

Training runs inside the API process. When it runs out of memory the
operating system kills the whole process without a Python error, so the user
only sees the API disappear and the experiment fails after the restart. A
rough estimate before loading the data turns that into a message that says
what to do.
"""

import os

import psutil

from services.errors import UserFacingError

# A CSV loaded with pandas takes about 3-4 times its size on disk; AutoGluon
# then copies it while preparing features and fitting several models.
MEMORY_PER_FILE_BYTE = 8

_GB = 1024**3


def estimated_training_bytes(paths: list[str]) -> int:
    return sum(os.path.getsize(p) for p in paths if p) * MEMORY_PER_FILE_BYTE


def check_memory_for_training(paths: list[str]) -> None:
    """Raise ``UserFacingError`` when the files clearly do not fit in memory."""
    needed = estimated_training_bytes(paths)
    available = psutil.virtual_memory().available
    if needed <= available:
        return
    raise UserFacingError(
        f"Este dataset necesita unos {needed / _GB:.1f} GB de memoria para "
        f"entrenar y el servidor solo tiene {available / _GB:.1f} GB libres. "
        "Si usas Docker Desktop, dale más memoria en Settings > Resources > "
        "Memory (con el motor WSL 2, en el archivo .wslconfig) o entrena con "
        "menos filas o columnas."
    )
