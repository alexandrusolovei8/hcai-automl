import { describeEvaluationSet } from './evaluation-set';
import { EvaluationSet } from '../interfaces/prediction.interface';

const base: EvaluationSet = {
  source: 'holdout',
  rows: 200,
  trainRows: 800,
  testFraction: 0.2,
  predictionLength: null,
  fromTestFile: false,
  stratified: true,
};

describe('describeEvaluationSet', () => {
  it('says the share of the data and the rows for an automatic split', () => {
    expect(describeEvaluationSet(base)).toBe(
      'Métricas calculadas sobre el conjunto de test: el 20 % de tus datos (200 filas), que el modelo no vio durante el entrenamiento.',
    );
  });

  it('names the uploaded test file and the OpenML split', () => {
    expect(describeEvaluationSet({ ...base, source: 'test_file' })).toContain(
      'archivo de test que subiste (200 filas)',
    );
    expect(describeEvaluationSet({ ...base, source: 'openml' })).toContain('tarea de OpenML');
  });

  it('describes time series by forecast steps', () => {
    const text = describeEvaluationSet({
      ...base,
      source: 'last_steps',
      rows: 30,
      predictionLength: 6,
    });
    expect(text).toContain('últimos 6 pasos de cada serie (30 valores)');
  });

  it('returns null for models trained before this was stored', () => {
    expect(describeEvaluationSet(undefined)).toBeNull();
  });
});
