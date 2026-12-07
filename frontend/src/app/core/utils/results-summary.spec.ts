import { resultsSummarySentence } from './results-summary';

describe('resultsSummarySentence', () => {
  it('describes a binary model with hits per 100 and AUC words', () => {
    expect(resultsSummarySentence('binary', { accuracy: 0.874, rocAuc: 0.912 })).toBe(
      'En el conjunto de test, el modelo acierta 87 de cada 100 casos y distingue muy bien las clases (AUC 0,91).',
    );
  });

  it('describes a multiclass model without AUC', () => {
    expect(resultsSummarySentence('multiclass', { accuracy: 0.5 })).toBe(
      'En el conjunto de test, el modelo acierta 50 de cada 100 casos.',
    );
  });

  it('clamps a negative R² to 0 % explained', () => {
    expect(resultsSummarySentence('regression', { r2: -0.3, rmse: 12.5 })).toContain(
      'explica el 0 %',
    );
  });

  it('describes a forecast with MAE and MAPE', () => {
    expect(resultsSummarySentence('time_series', { mae: 4.1, mape: 0.052 })).toBe(
      'Las previsiones se desvían de media 4,10 unidades del valor real (un 5 % en porcentaje).',
    );
  });

  it('returns null when metrics are missing', () => {
    expect(resultsSummarySentence('binary', {})).toBeNull();
    expect(resultsSummarySentence('binary', null)).toBeNull();
    expect(resultsSummarySentence(undefined, { accuracy: 1 })).toBeNull();
  });
});
