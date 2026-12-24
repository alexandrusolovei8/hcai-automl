import { extent } from './bar-chart';

/**
 * Text alternatives for the charts (WCAG 1.1.1). Screen readers get the same
 * conclusion the picture shows, not a list of every point.
 */
const fmt = (value: number, digits = 2): string =>
  value.toLocaleString('es-ES', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const mean = (values: number[]): number => values.reduce((s, v) => s + v, 0) / values.length;

function listWords(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

export function rocDescription(auc: number | undefined): string {
  const base =
    'Curva ROC: cuantos más positivos reales detecta el modelo por cada falso positivo, más se acerca la curva a la esquina superior izquierda.';
  return auc === undefined
    ? base
    : `${base} Área bajo la curva (AUC): ${fmt(auc)}; 0,5 sería azar y 1, perfecto.`;
}

export function featureImportanceDescription(
  data: Record<string, number> | null | undefined,
): string {
  const ranked = Object.entries(data ?? {})
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(([name]) => name);
  if (!ranked.length) return 'Importancia de las variables: sin datos.';
  const top = ranked.slice(0, 3);
  return `Importancia de las variables (${ranked.length} en total). Las que más influyen en el modelo son ${listWords(top)}.`;
}

export function errorHistogramDescription(errors: number[]): string {
  if (!errors.length) return 'Distribución del error: sin datos.';
  const [min, max] = extent(errors);
  return (
    `Histograma del error de ${errors.length.toLocaleString('es-ES')} predicciones. ` +
    `Error medio ${fmt(mean(errors))} (lo ideal es 0). Va de ${fmt(min)} ` +
    `a ${fmt(max)}; el error absoluto medio es ${fmt(mean(errors.map(Math.abs)))}.`
  );
}

function correlation(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 2) return null;
  const ma = mean(a.slice(0, n));
  const mb = mean(b.slice(0, n));
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : null;
}

export function scatterDescription(actual: number[], predicted: number[]): string {
  const n = Math.min(actual.length, predicted.length);
  if (!n) return 'Valores reales frente a predichos: sin datos.';
  const r = correlation(actual, predicted);
  const fit =
    r === null
      ? ''
      : ` Correlación entre ambos: ${fmt(r)}${r >= 0.9 ? ' (los puntos siguen de cerca la diagonal)' : r >= 0.7 ? ' (los puntos siguen la diagonal con dispersión)' : ' (los puntos se alejan bastante de la diagonal)'}.`;
  return `Gráfico de dispersión con ${n.toLocaleString('es-ES')} casos de test: valor real frente a valor predicho.${fit}`;
}

export function timeSeriesDescription(
  time: string[],
  actual: number[],
  predicted: number[],
): string {
  if (!time.length) return 'Serie temporal: sin datos.';
  const n = Math.min(actual.length, predicted.length);
  const mae = n ? mean(actual.slice(0, n).map((a, i) => Math.abs(a - predicted[i]))) : null;
  return (
    `Serie temporal de ${time.length.toLocaleString('es-ES')} puntos, de ${time[0]} a ${time[time.length - 1]}, ` +
    `con el valor real y la previsión.` +
    (mae === null ? '' : ` La previsión se separa de media ${fmt(mae)} unidades del valor real.`)
  );
}

export function shapDescription(explanations: { feature: string; contribution: number }[]): string {
  if (!explanations.length) return 'Explicación SHAP: sin datos.';
  const ranked = [...explanations].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution),
  );
  const parts = ranked
    .slice(0, 3)
    .map(
      (e) =>
        `${e.feature} ${e.contribution >= 0 ? 'sube' : 'baja'} el resultado ${fmt(Math.abs(e.contribution))}`,
    );
  return `Contribución de cada variable a esta predicción. Las que más pesan: ${listWords(parts)}.`;
}
