"""Regenerate the bundled example datasets: ``python -m sample_datasets.generate``.

All rows are synthetic: no real person, home or shop is behind them. The credit
data has a *deliberate* historical bias (women earn less and are recorded as
defaulting more often than their finances explain), so the fairness audit has
something to find. Do not draw conclusions about the real world from it.
"""

from pathlib import Path

import numpy as np
import pandas as pd

SEED = 42
FOLDER = Path(__file__).resolve().parent


def credit_risk(rows: int = 1000) -> pd.DataFrame:
    rng = np.random.default_rng(SEED)
    age = np.clip(rng.gamma(9, 4.6, rows), 19, 78).round().astype(int)
    sex = rng.choice(["hombre", "mujer"], rows, p=[0.58, 0.42])
    woman = sex == "mujer"
    job_years = np.clip(rng.exponential(6, rows), 0, age - 18).round().astype(int)
    income = rng.lognormal(7.55, 0.38, rows) * np.where(woman, 0.86, 1.0)
    income = (income + job_years * 22).round(-1).astype(int)
    housing = rng.choice(["propia", "alquiler", "familiar"], rows, p=[0.5, 0.36, 0.14])
    history = rng.choice(
        ["sin historial", "bueno", "regular", "malo"], rows, p=[0.18, 0.5, 0.21, 0.11]
    )
    savings = (rng.lognormal(7.6, 1.2, rows)).round(-1).astype(int)
    purpose = rng.choice(
        ["coche", "reforma", "estudios", "negocio", "consumo"],
        rows,
        p=[0.3, 0.2, 0.14, 0.13, 0.23],
    )
    amount = np.clip(rng.lognormal(8.9, 0.65, rows), 600, 60000).round(-2).astype(int)
    months = rng.choice([12, 18, 24, 36, 48, 60, 72], rows)

    burden = amount / months / income
    history_effect = pd.Series(history).map(
        {"bueno": -0.9, "sin historial": 0.1, "regular": 0.6, "malo": 1.7}
    )
    logit = (
        -2.35
        + 5.5 * np.clip(burden, 0, 0.6)
        + history_effect.to_numpy()
        + 0.45 * (housing == "alquiler")
        + 0.5 * (purpose == "negocio")
        - 0.35 * np.log1p(savings / 1000)
        - 0.05 * np.minimum(job_years, 15)
        + 0.5 * (age < 26)
        + 0.012 * months
        + 0.75 * woman  # the deliberate bias
        + rng.normal(0, 0.35, rows)
    )
    default = rng.random(rows) < 1 / (1 + np.exp(-logit))
    return pd.DataFrame(
        {
            "edad": age,
            "sexo": sex,
            "ingresos_mensuales": income,
            "antiguedad_laboral": job_years,
            "vivienda": housing,
            "historial_crediticio": history,
            "ahorros": savings,
            "finalidad": purpose,
            "importe": amount,
            "duracion_meses": months,
            "impago": np.where(default, "sí", "no"),
        }
    )


def house_prices(rows: int = 900) -> pd.DataFrame:
    rng = np.random.default_rng(SEED + 1)
    area = np.clip(rng.gamma(9, 10.5, rows), 28, 260).round().astype(int)
    rooms = np.clip((area / 28 + rng.normal(0, 0.6, rows)).round(), 1, 7).astype(int)
    baths = np.clip((area / 65 + rng.normal(0, 0.4, rows)).round(), 1, 4).astype(int)
    floor = rng.integers(0, 10, rows)
    years = np.clip(rng.gamma(3, 13, rows), 0, 120).round().astype(int)
    lift = np.where(rng.random(rows) < np.where(years > 50, 0.35, 0.85), "sí", "no")
    terrace = rng.choice(["sí", "no"], rows, p=[0.38, 0.62])
    areas = {
        "Centro": (4100, 0.8),
        "Ensanche": (3500, 1.9),
        "Puerto": (3000, 2.8),
        "Universidad": (2650, 3.9),
        "Las Lomas": (2100, 6.5),
    }
    district = rng.choice(list(areas), rows, p=[0.18, 0.25, 0.17, 0.2, 0.2])
    condition = rng.choice(
        ["a reformar", "bueno", "reformado", "obra nueva"],
        rows,
        p=[0.2, 0.45, 0.27, 0.08],
    )
    distance = np.clip(
        [areas[d][1] for d in district] + rng.normal(0, 0.45, rows), 0.1, None
    ).round(1)

    condition_effect = pd.Series(condition).map(
        {"a reformar": 0.8, "bueno": 1.0, "reformado": 1.13, "obra nueva": 1.27}
    )
    price = (
        np.array([areas[d][0] for d in district])
        * area**0.96
        * 1.15
        * condition_effect.to_numpy()
        * (1 - 0.0022 * np.minimum(years, 80))
        * np.where((lift == "no") & (floor > 2), 0.88, 1.0)
        * np.where(terrace == "sí", 1.05, 1.0)
        * (1 + 0.03 * (baths - 1))
        * rng.lognormal(0, 0.07, rows)
    )
    return pd.DataFrame(
        {
            "superficie_m2": area,
            "habitaciones": rooms,
            "banos": baths,
            "planta": floor,
            "antiguedad": years,
            "ascensor": lift,
            "terraza": terrace,
            "barrio": district,
            "estado": condition,
            "distancia_centro_km": distance,
            "precio_eur": price.round(-3).astype(int),
        }
    )


def weekly_sales(weeks: int = 104) -> pd.DataFrame:
    rng = np.random.default_rng(SEED + 2)
    dates = pd.date_range("2024-01-01", periods=weeks, freq="W-MON")
    step = np.arange(weeks)
    shops = {
        "Centro": (18500, 32, 0.16),
        "Norte": (12200, 18, 0.1),
        "Playa": (9800, 12, 0.38),
        "Aeropuerto": (15400, 45, 0.2),
    }
    frames = []
    for shop, (base, trend, season) in shops.items():
        phase = 26 if shop in ("Playa", "Aeropuerto") else 49  # summer or Christmas
        yearly = season * np.cos(2 * np.pi * (step - phase) / 52)
        sales = (base + trend * step) * (1 + yearly) * rng.lognormal(0, 0.045, weeks)
        frames.append(
            pd.DataFrame(
                {
                    "fecha": dates.strftime("%Y-%m-%d"),
                    "tienda": shop,
                    "ventas_eur": sales.round(-1).astype(int),
                }
            )
        )
    return pd.concat(frames, ignore_index=True)


def main() -> None:
    for name, frame in {
        "riesgo_crediticio": credit_risk(),
        "precios_vivienda": house_prices(),
        "ventas_semanales": weekly_sales(),
    }.items():
        frame.to_csv(
            FOLDER / f"{name}.csv", index=False, encoding="utf-8", lineterminator="\n"
        )


if __name__ == "__main__":
    main()
