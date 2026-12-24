# Backend: FastAPI + AutoGluon, CPU only.
# Python 3.10 matches the version the project is developed and tested with.
FROM python:3.10-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    OPENML_CACHE_DIR=/home/app/.openml

# libgomp: OpenMP runtime that LightGBM and XGBoost need.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# The CPU build of PyTorch: the default Linux wheel ships CUDA (several GB) that
# this image would never use.
COPY requirements.txt .
RUN pip install --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt

COPY . .

# Run as a normal user. user_models, user_datasets and the OpenML cache are
# volumes in docker-compose; creating them here gives the volumes the right owner
# on first use (Docker would create a missing mount point as root).
RUN useradd --create-home --uid 1000 app \
    && mkdir -p user_models user_datasets /home/app/.openml \
    && chown -R app:app /app /home/app/.openml
USER app

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/', timeout=4)"
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
