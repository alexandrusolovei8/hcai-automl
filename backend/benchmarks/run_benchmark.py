"""Fixed AutoML benchmark for this platform.

Trains every task of a small, fixed suite with one training configuration and
writes the results to ``docs/benchmarks.md`` (table for people) and
``docs/benchmarks.json`` (for diffing). When a previous ``benchmarks.json``
exists, the Markdown ends with what changed against it.

The suite only uses data that ships with scikit-learn or is generated here, so
it runs offline and gives the same split every time:

- breast_cancer (binary, 569 rows)
- wine (multiclass, 178 rows)
- diabetes (regression, 442 rows)
- synthetic_series (time series, 3 series x 200 daily points)

``--openml 31`` adds an OpenML task (needs network access to openml.org).

Run from ``backend/``::

    python -m benchmarks.run_benchmark --label "M2 baseline"
    python -m benchmarks.run_benchmark --time-limit 30 --presets good_quality

The training goes through ``services.automl``, the same code the app uses, so a
change to training shows up here.
"""

from __future__ import annotations

import argparse
import json
import platform
import shutil
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn import datasets

from services.automl import (
    DEFAULT_SEED,
    MAIN_METRIC,
    TrainingConfig,
    fit_tabular,
    fit_time_series,
    split_tabular,
)

BACKEND_DIR = Path(__file__).resolve().parent.parent
DOCS_DIR = BACKEND_DIR.parent / "docs"
JSON_PATH = DOCS_DIR / "benchmarks.json"
MD_PATH = DOCS_DIR / "benchmarks.md"

# A change smaller than this (relative) is reported as noise, not as a change.
NOISE = 0.01


def _sklearn_task(name: str, loader) -> tuple[pd.DataFrame, str]:
    bunch = loader(as_frame=True)
    df = bunch.frame.copy()
    return df, "target"


def _synthetic_series(seed: int) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []
    for item in range(3):
        steps = np.arange(200)
        values = (
            50
            + 10 * item
            + 0.05 * steps
            + 8 * np.sin(2 * np.pi * steps / 7)
            + rng.normal(0, 1.5, size=200)
        )
        for step, value in zip(steps, values):
            rows.append(
                {
                    "item_id": f"serie_{item}",
                    "timestamp": pd.Timestamp("2024-01-01")
                    + pd.Timedelta(days=int(step)),
                    "target": float(value),
                }
            )
    return pd.DataFrame(rows)


def _openml_task(task_id: int):
    from services.dataset_loader import load_from_openml

    X_train, y_train, X_test, y_test, label = load_from_openml(task_id)
    return (
        pd.concat([X_train, y_train], axis=1),
        pd.concat([X_test, y_test], axis=1),
        label,
    )


def _main_metric(problem_type: str, metrics: dict) -> tuple[str, float | None]:
    name, _ = MAIN_METRIC[problem_type]
    value = metrics.get(name)
    if value is None and problem_type == "binary":
        name, value = "accuracy", metrics.get("accuracy")
    return name, value


def _run_tabular(task: str, train, test, label, config, workdir) -> dict:
    save_path = workdir / task
    started = time.perf_counter()
    result = fit_tabular(train, test, label, config, str(save_path))
    seconds = time.perf_counter() - started
    metric, value = _main_metric(result.problem_type, result.metrics)
    return {
        "task": task,
        "problem_type": result.problem_type,
        "train_rows": len(train),
        "test_rows": len(test),
        "metric": metric,
        "value": value,
        "seconds": round(seconds, 1),
        "best_model": result.best_model,
        "models": result.models_trained,
    }


def _run_time_series(task: str, df: pd.DataFrame, config, workdir) -> dict:
    save_path = workdir / task
    started = time.perf_counter()
    result = fit_time_series(df, config, str(save_path))
    seconds = time.perf_counter() - started
    metric, value = _main_metric("time_series", result.metrics)
    return {
        "task": task,
        "problem_type": "time_series",
        "train_rows": int(len(df)),
        "test_rows": int(result.metrics.get("evaluation", {}).get("rows", 0)),
        "metric": metric,
        "value": value,
        "seconds": round(seconds, 1),
        "best_model": result.best_model,
        "models": result.models_trained,
    }


def run_suite(config: TrainingConfig, openml_tasks: list[int]) -> list[dict]:
    results = []
    # Windows cannot delete the log file AutoGluon still holds open; the system
    # clears its temporary folder later.
    with tempfile.TemporaryDirectory(
        prefix="benchmark_", ignore_cleanup_errors=True
    ) as tmp:
        workdir = Path(tmp)
        for task, loader in [
            ("breast_cancer", datasets.load_breast_cancer),
            ("wine", datasets.load_wine),
            ("diabetes", datasets.load_diabetes),
        ]:
            df, label = _sklearn_task(task, loader)
            if task in {"breast_cancer", "wine"}:
                df[label] = df[label].map(lambda v: f"clase_{v}")
            train, test = split_tabular(df, config, label)
            print(f"[benchmark] {task}: {len(train)} train / {len(test)} test")
            results.append(_run_tabular(task, train, test, label, config, workdir))

        for task_id in openml_tasks:
            train, test, label = _openml_task(task_id)
            task = f"openml_{task_id}"
            print(f"[benchmark] {task}: {len(train)} train / {len(test)} test")
            results.append(_run_tabular(task, train, test, label, config, workdir))

        print("[benchmark] synthetic_series")
        results.append(
            _run_time_series(
                "synthetic_series", _synthetic_series(DEFAULT_SEED), config, workdir
            )
        )
        shutil.rmtree(workdir, ignore_errors=True)
    return results


def _format_value(value) -> str:
    return "—" if value is None else f"{value:.4f}"


def _compare(previous: dict | None, results: list[dict]) -> list[str]:
    if not previous:
        return ["Primera ejecución: no hay resultados anteriores con los que comparar."]

    old = {row["task"]: row for row in previous.get("results", [])}
    lines = []
    for row in results:
        before = old.get(row["task"])
        if not before or before.get("value") is None or row["value"] is None:
            lines.append(f"- **{row['task']}**: sin dato anterior comparable.")
            continue
        _, higher_is_better = MAIN_METRIC[row["problem_type"]]
        delta = row["value"] - before["value"]
        relative = abs(delta) / max(abs(before["value"]), 1e-9)
        if relative < NOISE:
            verdict = "igual, dentro del ruido"
        elif (delta > 0) == higher_is_better:
            verdict = "mejor"
        else:
            verdict = "peor"
        lines.append(
            f"- **{row['task']}**: {row['metric']} {_format_value(before['value'])} → "
            f"{_format_value(row['value'])} ({verdict}); tiempo "
            f"{before['seconds']} s → {row['seconds']} s."
        )
    return lines


def write_report(label: str, config: TrainingConfig, results: list[dict]) -> None:
    previous = json.loads(JSON_PATH.read_text()) if JSON_PATH.exists() else None
    run = {
        "label": label,
        "date": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "machine": f"{platform.system()} {platform.machine()}, Python {platform.python_version()}",
        "config": config.model_dump(),
        "results": results,
    }

    rows = [
        "| Tarea | Tipo | Filas train / test | Métrica | Valor | Tiempo (s) | Mejor modelo | Modelos |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for row in results:
        rows.append(
            f"| {row['task']} | {row['problem_type']} | {row['train_rows']} / "
            f"{row['test_rows']} | {row['metric']} | {_format_value(row['value'])} | "
            f"{row['seconds']} | {row['best_model']} | {row['models']} |"
        )

    config_text = ", ".join(
        f"{k}={v}" for k, v in config.model_dump().items() if v not in (None, [])
    )
    markdown = "\n".join(
        [
            "# Benchmark",
            "",
            "Generado por `python -m benchmarks.run_benchmark` (skill `benchmark`). "
            "No lo edites a mano.",
            "",
            f"**Ejecución:** {label} · {run['date']} · {run['machine']}",
            "",
            f"**Configuración:** {config_text}",
            "",
            *rows,
            "",
            "Métrica principal: AUC ROC (binaria), accuracy (multiclase), RMSE "
            "(regresión y series; menor es mejor). Todas se calculan sobre el conjunto "
            "de test, que el modelo no ve al entrenar.",
            "",
            "## Cambios respecto a la ejecución anterior",
            "",
            *(
                [f"Anterior: {previous['label']} · {previous['date']}", ""]
                if previous
                else []
            ),
            *_compare(previous, results),
            "",
        ]
    )

    DOCS_DIR.mkdir(exist_ok=True)
    JSON_PATH.write_text(json.dumps(run, indent=2, ensure_ascii=False) + "\n")
    MD_PATH.write_text(markdown, encoding="utf-8")
    print(markdown)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--label", default="manual", help="Name shown in the report")
    parser.add_argument("--presets", default=None)
    parser.add_argument("--time-limit", type=int, default=None)
    parser.add_argument("--seed", type=int, default=None)
    parser.add_argument("--test-size", type=float, default=None)
    parser.add_argument("--openml", type=int, action="append", default=[])
    args = parser.parse_args()

    overrides = {
        key: value
        for key, value in {
            "presets": args.presets,
            "time_limit": args.time_limit,
            "seed": args.seed,
            "test_size": args.test_size,
        }.items()
        if value is not None
    }
    config = TrainingConfig(**overrides)
    results = run_suite(config, args.openml)
    write_report(args.label, config, results)


if __name__ == "__main__":
    main()
