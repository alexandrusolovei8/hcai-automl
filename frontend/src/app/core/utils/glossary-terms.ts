/**
 * Definitions of the technical terms the screens use, for tooltips and the help
 * page. They ship with the app so every term shown has an explanation; the
 * glossary stored in the database (per experience level) is added on top.
 */
export interface GlossaryEntry {
  term: string;
  definition: string;
  /** Other ways the screens write the same term (matched without accents or case). */
  aliases?: string[];
}

export const BUILT_IN_GLOSSARY: GlossaryEntry[] = [
  {
    term: 'Exactitud (accuracy)',
    aliases: ['exactitud', 'accuracy', 'aciertos'],
    definition:
      'Porcentaje de casos del conjunto de test que el modelo clasifica bien. Puede engañar si una clase es mucho más frecuente que las demás.',
  },
  {
    term: 'Exactitud balanceada',
    aliases: ['balanced accuracy', 'exactitud balanceada'],
    definition:
      'Media de los aciertos de cada clase por separado. Útil cuando las clases están desbalanceadas.',
  },
  {
    term: 'AUC ROC',
    aliases: ['auc', 'roc auc', 'roc_auc', 'área bajo la curva'],
    definition:
      'Probabilidad de que el modelo puntúe más alto un caso positivo que uno negativo elegidos al azar. 0,5 es azar y 1 es perfecto.',
  },
  {
    term: 'Curva ROC',
    aliases: ['roc', 'curva roc', 'curvas roc'],
    definition:
      'Muestra, para cada umbral de decisión, cuántos positivos reales detecta el modelo frente a cuántos negativos marca por error.',
  },
  {
    term: 'F1',
    aliases: ['f1', 'f1-score'],
    definition:
      'Media armónica entre precisión (de lo que marca como positivo, cuánto lo es) y exhaustividad (de los positivos reales, cuántos encuentra).',
  },
  {
    term: 'Matriz de confusión',
    aliases: ['matriz de confusión', 'matrices de confusión'],
    definition:
      'Tabla que cruza el valor real (filas) con lo que predijo el modelo (columnas). La diagonal son los aciertos.',
  },
  {
    term: 'R²',
    aliases: ['r2', 'r²', 'coeficiente de determinación'],
    definition:
      'Qué parte de la variación del valor real explica el modelo. 1 es perfecto; 0, lo mismo que predecir siempre la media.',
  },
  {
    term: 'RMSE',
    aliases: ['rmse', 'error cuadrático medio'],
    definition:
      'Error típico de las predicciones, en las mismas unidades que el objetivo. Penaliza más los errores grandes.',
  },
  {
    term: 'MAE',
    aliases: ['mae', 'error absoluto medio', 'error medio'],
    definition:
      'Distancia media entre la predicción y el valor real, en las mismas unidades que el objetivo.',
  },
  {
    term: 'MAPE',
    aliases: ['mape'],
    definition: 'Error medio expresado como porcentaje del valor real.',
  },
  {
    term: 'Conjunto de test',
    aliases: ['test', 'conjunto de test', 'datos de test'],
    definition:
      'Filas que se apartan antes de entrenar y el modelo nunca ve. Todas las métricas que mostramos se calculan con ellas.',
  },
  {
    term: 'Validación',
    aliases: ['validación', 'datos de validación'],
    definition:
      'Parte de los datos de entrenamiento que AutoGluon reserva para comparar modelos y elegir el mejor, sin tocar el test.',
  },
  {
    term: 'Ensemble',
    aliases: ['ensemble', 'combinación de varios modelos'],
    definition:
      'Modelo que combina las predicciones de varios modelos. Suele acertar más, pero es más lento al predecir.',
  },
  {
    term: 'Importancia de las variables',
    aliases: ['importancia', 'importancia de las variables'],
    definition:
      'Cuánto empeora el modelo en test si se desordenan los valores de una columna. Cuanto más empeora, más se apoya en ella.',
  },
  {
    term: 'SHAP',
    aliases: ['shap'],
    definition:
      'Método que reparte una predicción concreta entre las columnas: cuánto empujó cada valor hacia arriba o hacia abajo respecto a la media.',
  },
  {
    term: 'Confianza',
    aliases: ['confianza', 'baja confianza'],
    definition:
      'Probabilidad que el modelo da a la clase que ha predicho. Por debajo del 60 % (dos clases) la marcamos como baja.',
  },
  {
    term: 'Intervalo del 80 %',
    aliases: ['intervalo del 80 %', 'intervalo'],
    definition:
      'Rango en el que el modelo espera que caiga el valor real 8 de cada 10 veces.',
  },
  {
    term: 'Paridad demográfica',
    aliases: ['paridad demográfica'],
    definition:
      'Diferencia máxima entre grupos en el porcentaje de casos que el modelo asigna a la clase positiva.',
  },
  {
    term: 'Igualdad de oportunidades',
    aliases: ['igualdad de oportunidades'],
    definition:
      'Diferencia máxima entre grupos en el porcentaje de positivos reales que el modelo detecta.',
  },
  {
    term: 'Semilla',
    aliases: ['semilla', 'seed'],
    definition:
      'Número que fija el azar (por ejemplo, qué filas van a test). Con la misma semilla, el mismo entrenamiento da el mismo resultado.',
  },
  {
    term: 'Sobreajuste',
    aliases: ['sobreajuste', 'overfitting'],
    definition:
      'Cuando el modelo memoriza los datos de entrenamiento y acierta mucho menos con datos nuevos.',
  },
];

export const normalizeTerm = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/** Built-in definition for a term as the screens write it, or null. */
export function findBuiltInTerm(text: string): GlossaryEntry | null {
  const key = normalizeTerm(text);
  return (
    BUILT_IN_GLOSSARY.find(
      (e) =>
        normalizeTerm(e.term) === key || (e.aliases ?? []).some((a) => normalizeTerm(a) === key),
    ) ?? null
  );
}
