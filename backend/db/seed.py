"""Reference data the app needs in the database: the glossary per experience level.

``seed_glossary`` runs at every start (after the migrations) and only fills the
levels that have no terms yet, so a fresh install always has a glossary and
terms edited in the database are never overwritten.
"""

import logging

from sqlalchemy.orm import Session

from db.models import Glossary
from schemas.enums import ExperienceLevelEnum

logger = logging.getLogger(__name__)

LOW = ExperienceLevelEnum.LOW.value
MEDIUM = ExperienceLevelEnum.MEDIUM.value
HIGH = ExperienceLevelEnum.HIGH.value

# term: (definition for Bajo, for Medio, for Alto)
GLOSSARY: dict[str, tuple[str, str, str]] = {
    "AutoML": (
        "Un programa que prueba muchos modelos por ti y se queda con el que mejor "
        "funciona con tus datos.",
        "Automatiza la preparación de los datos, la elección del modelo y su ajuste. "
        "Aquí lo hace AutoGluon.",
        "Búsqueda automática de preprocesado, familias de modelos y ensamblado bajo un "
        "límite de tiempo. AutoGluon prioriza el apilado (stacking) y el bagging frente "
        "a la búsqueda de hiperparámetros.",
    ),
    "Variable objetivo (target)": (
        "La columna que quieres adivinar, por ejemplo el precio de una casa.",
        "La columna que el modelo aprende a predecir a partir de las demás.",
        "La variable dependiente y. Su tipo decide la tarea (binaria, multiclase o "
        "regresión) y la métrica por defecto.",
    ),
    "Variable predictora (feature)": (
        "Cada una de las columnas que el modelo mira para hacer su predicción.",
        "Columna de entrada del modelo. Cuanto más relacionada esté con el objetivo, "
        "más ayuda a predecirlo.",
        "Variable independiente. Evita las que no existirán al predecir: provocan fuga "
        "de información (data leakage).",
    ),
    "Clasificación": (
        "Predecir a qué grupo pertenece algo: sí o no, o rojo, verde y azul.",
        "Predecir una categoría. Es binaria con dos clases y multiclase con más.",
        "Estimar P(clase | x). La clase final depende del umbral de decisión, que se "
        "puede calibrar según el coste de cada error.",
    ),
    "Regresión": (
        "Predecir un número, como un precio o una temperatura.",
        "Predecir un valor numérico continuo. El error se mide en las mismas unidades "
        "que el objetivo (RMSE, MAE).",
        "Estimar E[y | x] (o un cuantil). RMSE penaliza los errores grandes; MAE es más "
        "robusto frente a valores atípicos.",
    ),
    "Serie temporal": (
        "Datos ordenados por fecha, como las ventas de cada semana.",
        "Observaciones de una misma variable a lo largo del tiempo. Se predicen los "
        "próximos pasos a partir del pasado.",
        "Datos con dependencia temporal: la evaluación usa los últimos pasos de cada "
        "serie, nunca una partición aleatoria.",
    ),
    "Sesgo (bias)": (
        "Cuando el modelo trata peor a unas personas que a otras sin un motivo justo.",
        "Diferencia sistemática en los resultados entre grupos. Suele venir de los "
        "datos con los que se entrenó.",
        "Disparidad entre grupos protegidos. Se mide, entre otras, con la paridad "
        "demográfica y la igualdad de oportunidades, que en general no se pueden "
        "cumplir a la vez.",
    ),
    "Atributo protegido": (
        "Un dato personal delicado, como el sexo o la edad, que no debería "
        "perjudicar a nadie.",
        "Característica por la que la ley o la ética prohíben discriminar: sexo, edad, "
        "origen, religión…",
        "Variable sensible usada para auditar. Excluirla del entrenamiento no basta: "
        "otras variables pueden actuar como sustitutas (proxies).",
    ),
    "Valor atípico (outlier)": (
        "Un valor muy distinto de los demás. Puede ser un error al anotarlo.",
        "Valor muy alejado del resto. Comprueba si es un error de captura o un caso real.",
        "Observación extrema (aquí, a más de 3 × IQR de los cuartiles). Los modelos de "
        "árboles la toleran; los lineales y el RMSE, no tanto.",
    ),
    "Clases desbalanceadas": (
        "Cuando casi todos los ejemplos son del mismo grupo y hay muy pocos del otro.",
        "Una clase aparece mucho menos que las demás. La exactitud puede parecer buena "
        "aunque el modelo nunca acierte la clase minoritaria.",
        "Distribución de clases asimétrica. Prefiere AUC, F1 o exactitud balanceada, y "
        "particiones estratificadas como la que usa esta aplicación.",
    ),
    "Ficha del modelo (model card)": (
        "Un resumen que dice qué hace el modelo, cómo de bien y con qué cuidado usarlo.",
        "Documento con los datos, las métricas, el uso previsto y las limitaciones de "
        "un modelo.",
        "Documentación estandarizada (Mitchell et al., 2019) para auditar un modelo: "
        "uso previsto, evaluación desagregada y riesgos conocidos.",
    ),
    "Análisis What-If": (
        "Cambiar un dato y ver cómo cambia la respuesta del modelo.",
        "Simulación de un caso: modificas sus valores y comparas la predicción y la "
        "explicación.",
        "Análisis de sensibilidad local sobre una instancia. Describe el modelo, no "
        "relaciones causales del mundo real.",
    ),
}


def glossary_rows() -> list[Glossary]:
    return [
        Glossary(term=term, definition=definition, expert_level=level)
        for term, definitions in GLOSSARY.items()
        for level, definition in zip((LOW, MEDIUM, HIGH), definitions)
    ]


def seed_glossary(db: Session) -> int:
    """Add the default terms of every level that has none. Returns rows added."""
    present = {level for (level,) in db.query(Glossary.expert_level).distinct()}
    rows = [row for row in glossary_rows() if row.expert_level not in present]
    if rows:
        db.add_all(rows)
        db.commit()
        logger.info("Glossary: %s default terms added", len(rows))
    return len(rows)
