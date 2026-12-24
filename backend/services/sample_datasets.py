"""Bundled example datasets, to try the whole flow without a file of your own.

The CSV files in ``sample_datasets/`` are synthetic (``generate.py`` there makes
them from a fixed seed). Loading one copies it into the caller's upload folder,
so from there on it behaves exactly like an uploaded file.
"""

import shutil
import uuid
from dataclasses import dataclass, field
from pathlib import Path

from fastapi import HTTPException

from db.models import User
from services.uploads import user_datasets_dir

SAMPLES_DIR = Path(__file__).resolve().parent.parent / "sample_datasets"


@dataclass(frozen=True)
class SampleDataset:
    key: str
    title: str
    summary: str
    highlight: str
    icon: str
    problem_type: str
    rows: int
    target: str
    scope: str
    criticality: str
    # Column name -> description, in file order.
    columns: dict[str, str]
    time_column: str | None = None
    id_columns: tuple[str, ...] = field(default_factory=tuple)
    time_limit: int = 60

    @property
    def path(self) -> Path:
        return SAMPLES_DIR / f"{self.key}.csv"


SAMPLES = (
    SampleDataset(
        key="riesgo_crediticio",
        title="Riesgo de crédito",
        summary="¿Devolverá el cliente su préstamo? 1.000 solicitudes ficticias.",
        highlight="Incluye sexo y edad para auditar si el modelo es justo.",
        icon="account_balance",
        problem_type="classification",
        rows=1000,
        target="impago",
        scope="Banca",
        criticality="high",
        columns={
            "edad": "Edad del solicitante en años",
            "sexo": "Sexo del solicitante (atributo protegido)",
            "ingresos_mensuales": "Ingresos netos al mes, en euros",
            "antiguedad_laboral": "Años en el trabajo actual",
            "vivienda": "Situación de la vivienda: propia, alquiler o familiar",
            "historial_crediticio": "Cómo pagó créditos anteriores",
            "ahorros": "Ahorros en la cuenta, en euros",
            "finalidad": "Para qué pide el préstamo",
            "importe": "Importe solicitado, en euros",
            "duracion_meses": "Plazo de devolución, en meses",
            "impago": "Si dejó de pagar el préstamo (sí o no)",
        },
    ),
    SampleDataset(
        key="precios_vivienda",
        title="Precio de viviendas",
        summary="¿Cuánto vale un piso? 900 viviendas ficticias de una ciudad.",
        highlight="Ideal para el simulador: cambia los metros y mira el precio.",
        icon="home_work",
        problem_type="regression",
        rows=900,
        target="precio_eur",
        scope="Inmobiliario",
        criticality="medium",
        columns={
            "superficie_m2": "Superficie construida, en metros cuadrados",
            "habitaciones": "Número de habitaciones",
            "banos": "Número de baños",
            "planta": "Planta del edificio (0 es bajo)",
            "antiguedad": "Años desde que se construyó",
            "ascensor": "Si el edificio tiene ascensor",
            "terraza": "Si tiene terraza",
            "barrio": "Zona de la ciudad",
            "estado": "Estado de conservación",
            "distancia_centro_km": "Distancia al centro, en kilómetros",
            "precio_eur": "Precio de venta, en euros",
        },
    ),
    SampleDataset(
        key="ventas_semanales",
        title="Ventas semanales",
        summary="¿Cuánto venderá cada tienda? 4 tiendas durante 104 semanas.",
        highlight="Previsión de series temporales con intervalo del 80 %.",
        icon="storefront",
        problem_type="time_series",
        rows=416,
        target="ventas_eur",
        scope="Comercio",
        criticality="low",
        columns={
            "fecha": "Lunes de la semana",
            "tienda": "Tienda a la que corresponden las ventas",
            "ventas_eur": "Ventas de la semana, en euros",
        },
        time_column="fecha",
        id_columns=("tienda",),
        time_limit=120,
    ),
)

_BY_KEY = {sample.key: sample for sample in SAMPLES}


def list_samples() -> list[SampleDataset]:
    return list(SAMPLES)


def load_sample(user: User, key: str) -> dict:
    """Copy the example into the user's folder and return the filled-in project."""
    sample = _BY_KEY.get(key)
    if sample is None:
        raise HTTPException(status_code=404, detail="Ese ejemplo no existe.")

    folder = user_datasets_dir(user)
    folder.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}.csv"
    shutil.copyfile(sample.path, folder / stored_name)

    return {
        "key": sample.key,
        "file_path": stored_name,
        "name": f"Ejemplo: {sample.title}",
        "scope": sample.scope,
        "criticality": sample.criticality,
        "problem_type": sample.problem_type,
        "time_limit": sample.time_limit,
        "columns": [
            {
                "column_name": name,
                "user_description": description,
                "is_target": name == sample.target,
                "is_time_column": name == sample.time_column,
                "is_id_column": name in sample.id_columns,
            }
            for name, description in sample.columns.items()
        ],
    }
