import { EvaluationSet } from '../interfaces/prediction.interface';

const rowsLabel = (rows: number, unit = 'filas'): string =>
  `${rows.toLocaleString('es-ES')} ${unit}`;

/**
 * One sentence, in plain Spanish, saying which data the metrics were computed on
 * and how many rows that is. Null when the model predates this information.
 */
export function describeEvaluationSet(evaluation: EvaluationSet | undefined | null): string | null {
  if (!evaluation) {
    return null;
  }

  const rows = rowsLabel(evaluation.rows);
  const unseen = 'que el modelo no vio durante el entrenamiento';

  switch (evaluation.source) {
    case 'holdout': {
      const percent = Math.round((evaluation.testFraction ?? 0) * 100);
      return `Métricas calculadas sobre el conjunto de test: el ${percent} % de tus datos (${rows}), ${unseen}.`;
    }
    case 'test_file':
      return `Métricas calculadas sobre el archivo de test que subiste (${rows}), ${unseen}.`;
    case 'openml':
      return `Métricas calculadas sobre la partición de test definida por la tarea de OpenML (${rows}), ${unseen}.`;
    case 'last_steps': {
      const steps = evaluation.predictionLength ?? 0;
      const where = evaluation.fromTestFile ? ' del archivo de test que subiste' : '';
      return `Métricas calculadas sobre los últimos ${steps} pasos de cada serie${where} (${rowsLabel(evaluation.rows, 'valores')}), ${unseen}.`;
    }
    default:
      return null;
  }
}
