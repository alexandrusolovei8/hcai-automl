import { MetricsResponse } from '../interfaces/prediction.interface';

const num = (value: number, digits: number): string =>
  value.toLocaleString('es-ES', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const percent = (fraction: number): string => `${num(fraction * 100, 0)} %`;

function aucWords(auc: number): string {
  if (auc >= 0.9) return 'distingue muy bien las clases';
  if (auc >= 0.8) return 'distingue bien las clases';
  if (auc >= 0.7) return 'distingue las clases de forma aceptable';
  return 'le cuesta distinguir las clases';
}

/**
 * One plain sentence that says how good the model is, for the top of the results.
 * Returns null when the metrics needed for the problem type are missing.
 */
export function resultsSummarySentence(
  problemType: string | undefined,
  metrics: MetricsResponse | null,
): string | null {
  if (!metrics) return null;
  switch (problemType) {
    case 'binary':
    case 'multiclass': {
      if (metrics.accuracy === undefined) return null;
      const hits = Math.round(metrics.accuracy * 100);
      let sentence = `En el conjunto de test, el modelo acierta ${hits} de cada 100 casos`;
      if (problemType === 'binary' && metrics.rocAuc !== undefined) {
        sentence += ` y ${aucWords(metrics.rocAuc)} (AUC ${num(metrics.rocAuc, 2)})`;
      }
      return `${sentence}.`;
    }
    case 'regression': {
      if (metrics.r2 === undefined || metrics.rmse === undefined) return null;
      const explained = Math.max(0, metrics.r2);
      return (
        `El modelo explica el ${percent(explained)} de la variación del objetivo ` +
        `y sus predicciones se desvían unas ${num(metrics.rmse, 2)} unidades de media (RMSE).`
      );
    }
    case 'time_series': {
      if (metrics.mae === undefined) return null;
      let sentence = `Las previsiones se desvían de media ${num(metrics.mae, 2)} unidades del valor real`;
      if (metrics.mape !== undefined) sentence += ` (un ${percent(metrics.mape)} en porcentaje)`;
      return `${sentence}.`;
    }
    default:
      return null;
  }
}
