"""MCP wiring: registers the tools and runs over stdio.

Run:  HCAI_API_TOKEN=... python -m hcai_mcp.server
start_training is registered only with HCAI_ALLOW_TRAINING=1 (read-only by default).
"""

from typing import Literal

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

from . import tools
from .client import ApiError, AutoMLClient
from .config import ConfigError, Settings

READ_ONLY = ToolAnnotations(read_only_hint=True, open_world_hint=False)

INSTRUCTIONS = (
    "Plataforma AutoML del usuario. Empieza con list_projects; los ids de "
    "experimento salen de list_experiments. Las métricas y el análisis por grupos "
    "se calculan solo con el conjunto de test. Antes de decir qué experimento es "
    "mejor, usa compare_experiments y menciona sus avisos si los hay."
)

Presets = Literal["medium_quality", "good_quality", "high_quality", "best_quality"]
ModelFamily = Literal["GBM", "CAT", "XGB", "RF", "XT", "NN_TORCH", "FASTAI"]


def _call(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except ApiError as error:
        raise ToolError(str(error)) from None


def build_server(client: AutoMLClient, allow_training: bool = False) -> MCPServer:
    server = MCPServer(name="hcai-automl", instructions=INSTRUCTIONS)

    @server.tool(annotations=READ_ONLY)
    def list_projects() -> dict:
        """Proyectos del usuario con su estado, tipo de problema y experimento activo."""
        return _call(tools.list_projects, client)

    @server.tool(annotations=READ_ONLY)
    def list_experiments(project_id: int) -> dict:
        """Entrenamientos (experimentos) de un proyecto, del más reciente al más antiguo."""
        return _call(tools.list_experiments, client, project_id)

    @server.tool(annotations=READ_ONLY)
    def get_experiment(project_id: int, experiment_id: int) -> dict:
        """Detalle de un experimento: configuración, métricas de test, mejores modelos
        y variables más importantes."""
        return _call(tools.get_experiment, client, project_id, experiment_id)

    @server.tool(annotations=READ_ONLY)
    def compare_experiments(project_id: int, experiment_ids: list[int]) -> dict:
        """Compara 2 o 3 experimentos terminados del mismo proyecto. Avisa si no
        usan el mismo conjunto de test o la misma métrica."""
        return _call(tools.compare_experiments, client, project_id, experiment_ids)

    @server.tool(annotations=READ_ONLY)
    def get_group_analysis(
        project_id: int, experiment_id: int, column: str | None = None
    ) -> dict:
        """Cómo funciona el modelo en cada grupo de una columna (p. ej. sexo o edad),
        con el peor grupo y métricas de equidad. Sin columna: columnas disponibles."""
        return _call(
            tools.get_group_analysis, client, project_id, experiment_id, column
        )

    @server.tool(annotations=READ_ONLY)
    def get_training_status(project_id: int) -> dict:
        """Estado y progreso del último entrenamiento del proyecto."""
        return _call(tools.get_training_status, client, project_id)

    @server.tool(annotations=READ_ONLY)
    def explain_prediction(project_id: int, row: dict) -> dict:
        """Explica con SHAP la predicción del modelo activo para una fila
        {columna: valor}. Solo datos tabulares; puede tardar."""
        return _call(tools.explain_prediction, client, project_id, row)

    if allow_training:

        @server.tool(
            annotations=ToolAnnotations(
                read_only_hint=False, destructive_hint=False, open_world_hint=False
            )
        )
        def start_training(
            project_id: int,
            presets: Presets = "medium_quality",
            time_limit: int | None = None,
            eval_metric: str | None = None,
            excluded_model_types: list[ModelFamily] | None = None,
            test_size: float | None = None,
            seed: int | None = None,
            excluded_columns: list[str] | None = None,
            prediction_length: int | None = None,
        ) -> dict:
            """Lanza un nuevo entrenamiento del proyecto. La API valida la
            configuración con las mismas reglas que el formulario web.
            time_limit en segundos (10-3600); test_size entre 0,1 y 0,5."""
            config = {
                "presets": presets,
                "time_limit": time_limit,
                "eval_metric": eval_metric,
                "excluded_model_types": excluded_model_types,
                "test_size": test_size,
                "seed": seed,
                "excluded_columns": excluded_columns,
                "prediction_length": prediction_length,
            }
            return _call(tools.start_training, client, project_id, config)

    return server


def main() -> None:
    try:
        settings = Settings.from_env()
    except ConfigError as error:
        raise SystemExit(str(error)) from None
    client = AutoMLClient.connect(
        settings.api_url, settings.token, settings.timeout_seconds
    )
    build_server(client, settings.allow_training).run("stdio")


if __name__ == "__main__":
    main()
