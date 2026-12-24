"""What each MCP tool does, as plain functions of an AutoMLClient.

Kept apart from the MCP wiring so the contract tests can run them against the
real API without the MCP SDK. Answers are trimmed for a language model: no
chart arrays, only the numbers and sentences needed to reason about a run.
"""

from typing import Any

from .client import ApiError, AutoMLClient

# Scalar test metrics worth showing; chart data (curves, histograms) is dropped.
SCALAR_METRICS = ("accuracy", "roc_auc", "r2", "rmse", "mae", "mape")
MAX_COMPARED = 3
TOP_FEATURES = 10
TOP_LEADERBOARD = 5
TOP_CONTRIBUTIONS = 8


def _test_metrics(metrics: dict | None) -> dict:
    metrics = metrics or {}
    return {k: metrics[k] for k in SCALAR_METRICS if metrics.get(k) is not None}


def _config_summary(config: dict | None) -> dict:
    config = config or {}
    keys = (
        "presets",
        "time_limit",
        "eval_metric",
        "test_size",
        "seed",
        "excluded_model_types",
        "excluded_columns",
        "prediction_length",
    )
    return {k: config.get(k) for k in keys if k in config}


def list_projects(client: AutoMLClient) -> dict:
    projects = client.projects()
    return {
        "projects": [
            {
                "id": p["id"],
                "name": p["name"],
                "status": p["status"],
                "problem_type": p.get("problem_type"),
                "criticality": p.get("criticality"),
                "openml_task_id": p.get("openml_task_id"),
                "active_experiment_id": p.get("active_experiment_id"),
                "experiments": p.get("experiments", 0),
                "ready_experiments": p.get("ready_experiments", 0),
            }
            for p in projects
        ]
    }


def list_experiments(client: AutoMLClient, project_id: int) -> dict:
    return {
        "project_id": project_id,
        "experiments": [
            {
                "id": e["id"],
                "status": e["status"],
                "created_at": e["created_at"],
                "is_active": e.get("is_active", False),
                "best_model": e.get("best_model"),
                "main_metric": e.get("main_metric"),
                "config": _config_summary(e.get("config")),
                "error_message": e.get("error_message"),
            }
            for e in client.experiments(project_id)
        ],
    }


def get_experiment(client: AutoMLClient, project_id: int, experiment_id: int) -> dict:
    e = client.experiment(project_id, experiment_id)
    importance = sorted(
        (e.get("feature_importance") or {}).items(), key=lambda kv: -abs(kv[1])
    )
    metrics = e.get("metrics") or {}
    return {
        "id": e["id"],
        "project_id": e["project_id"],
        "status": e["status"],
        "problem_type": e.get("problem_type"),
        "is_active": e.get("is_active", False),
        "created_at": e["created_at"],
        "fit_seconds": e.get("fit_seconds"),
        "config": _config_summary(e.get("config")),
        "best_model": e.get("best_model"),
        "main_metric": e.get("main_metric"),
        "test_metrics": _test_metrics(metrics),
        "evaluation": metrics.get("evaluation"),
        "leaderboard_top": (e.get("leaderboard") or [])[:TOP_LEADERBOARD],
        "top_features": [
            {"feature": name, "importance": value}
            for name, value in importance[:TOP_FEATURES]
        ],
        "error_message": e.get("error_message"),
    }


def _same_test_set(a: dict, b: dict) -> bool:
    ea, eb = a.get("evaluation") or {}, b.get("evaluation") or {}
    keys = ("source", "rows", "test_fraction")
    same_eval = all(ea.get(k) == eb.get(k) for k in keys)
    # A holdout split depends on the seed too, and on whether it was stratified
    # (runs from before stratified splits do not say, which means they were not).
    if ea.get("source") == "holdout":
        same_eval = (
            same_eval
            and a["config"].get("seed") == b["config"].get("seed")
            and bool(ea.get("stratified")) == bool(eb.get("stratified"))
        )
    return same_eval


def compare_experiments(
    client: AutoMLClient, project_id: int, experiment_ids: list[int]
) -> dict:
    ids = list(dict.fromkeys(experiment_ids))
    if not 2 <= len(ids) <= MAX_COMPARED:
        raise ApiError(f"Elige entre 2 y {MAX_COMPARED} experimentos distintos.")
    runs = [get_experiment(client, project_id, i) for i in ids]
    not_ready = [r["id"] for r in runs if r["status"] != "ready"]
    if not_ready:
        raise ApiError(
            f"Solo se pueden comparar experimentos terminados; no lo están: {not_ready}."
        )

    warnings = []
    metrics = {r["main_metric"]["metric"] for r in runs if r.get("main_metric")}
    if len(metrics) > 1:
        warnings.append(
            "Usan métricas principales distintas; compara las métricas de test."
        )
    if not all(_same_test_set(runs[0], r) for r in runs[1:]):
        warnings.append(
            "No se evaluaron sobre el mismo conjunto de test (cambia la semilla, "
            "el tamaño del test o el origen), así que la diferencia puede deberse "
            "a los datos y no al modelo."
        )

    best = None
    scored = [r for r in runs if r.get("main_metric")]
    if scored and len(metrics) == 1:
        higher = scored[0]["main_metric"].get("higher_is_better", True)
        best_run = (max if higher else min)(
            scored, key=lambda r: r["main_metric"]["value"]
        )
        best = {"experiment_id": best_run["id"], **best_run["main_metric"]}

    return {
        "project_id": project_id,
        "experiments": [
            {
                "id": r["id"],
                "created_at": r["created_at"],
                "config": r["config"],
                "best_model": r["best_model"],
                "main_metric": r["main_metric"],
                "test_metrics": r["test_metrics"],
                "fit_seconds": r["fit_seconds"],
                "top_features": [f["feature"] for f in r["top_features"][:5]],
            }
            for r in runs
        ],
        "best": best,
        "comparable": not warnings,
        "warnings": warnings,
    }


def get_group_analysis(
    client: AutoMLClient,
    project_id: int,
    experiment_id: int,
    column: str | None = None,
) -> dict:
    analysis = client.groups(project_id, experiment_id, column)
    report = analysis.get("report")
    result: dict[str, Any] = {
        "available_columns": analysis.get("available", []),
        "suggested_columns": analysis.get("suggested", []),
        "high_criticality": analysis.get("high_criticality", False),
        "note": "Calculado solo con el conjunto de test.",
    }
    if report:
        worst = [g for g in report["groups"] if g.get("worst")]
        result["report"] = {
            "column": report["column"],
            "metric": report["metric"],
            "higher_is_better": report["higher_is_better"],
            "positive_class": report.get("positive_class"),
            "groups": report["groups"],
            "worst_group": worst[0]["group"] if worst else None,
            "demographic_parity_difference": report.get(
                "demographic_parity_difference"
            ),
            "equal_opportunity_difference": report.get("equal_opportunity_difference"),
        }
    return result


def start_training(client: AutoMLClient, project_id: int, config: dict) -> dict:
    # The API validates the config with the same schema as the web form.
    clean = {k: v for k, v in config.items() if v is not None}
    started = client.start_training(project_id, clean)
    return {
        "project_id": started["project_id"],
        "experiment_id": started["experiment_id"],
        "status": started["status"],
        "next_step": "Consulta get_training_status hasta que el estado sea ready o failed.",
    }


def get_training_status(client: AutoMLClient, project_id: int) -> dict:
    return client.status(project_id)


def explain_prediction(client: AutoMLClient, project_id: int, row: dict) -> dict:
    if not row:
        raise ApiError("Pasa la fila a explicar como un objeto {columna: valor}.")
    result = client.explain(project_id, row)
    contributions = sorted(
        result.get("explanations", []), key=lambda e: -abs(e["contribution"])
    )
    return {
        "base_value": result.get("base_value"),
        "explained_class": result.get("explained_class"),
        "prediction_value": (result.get("base_value") or 0)
        + sum(e["contribution"] for e in contributions),
        "top_contributions": contributions[:TOP_CONTRIBUTIONS],
        "note": "Valores SHAP: cuánto sube o baja cada variable el resultado "
        "respecto al valor base.",
    }
