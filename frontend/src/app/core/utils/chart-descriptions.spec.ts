import {
  errorHistogramDescription,
  featureImportanceDescription,
  rocDescription,
  scatterDescription,
  shapDescription,
  timeSeriesDescription,
} from './chart-descriptions';

describe('chart descriptions', () => {
  it('mentions the AUC of a ROC curve', () => {
    expect(rocDescription(0.876)).toContain('AUC): 0,88');
    expect(rocDescription(undefined)).not.toContain('AUC)');
  });

  it('names the three most important features by absolute value', () => {
    expect(featureImportanceDescription({ a: 0.1, b: -0.9, c: 0.5, d: 0.05 })).toContain(
      'son b, c y a.',
    );
    expect(featureImportanceDescription({})).toContain('sin datos');
  });

  it('summarises an error histogram', () => {
    const text = errorHistogramDescription([-2, -1, 0, 1, 2]);
    expect(text).toContain('5 predicciones');
    expect(text).toContain('Error medio 0,00');
    expect(text).toContain('de -2,00 a 2,00');
  });

  it('describes the fit of a scatter plot with the correlation', () => {
    expect(scatterDescription([1, 2, 3, 4], [1, 2, 3, 4])).toContain(
      '1,00 (los puntos siguen de cerca',
    );
    expect(scatterDescription([], [])).toContain('sin datos');
  });

  it('describes a time series span and its mean gap', () => {
    const text = timeSeriesDescription(['2024-01', '2024-02'], [10, 20], [12, 18]);
    expect(text).toContain('de 2024-01 a 2024-02');
    expect(text).toContain('2,00 unidades');
  });

  it('says which features push a SHAP explanation up or down', () => {
    const text = shapDescription([
      { feature: 'edad', contribution: -0.3 },
      { feature: 'ingresos', contribution: 0.5 },
    ]);
    expect(text).toContain('ingresos sube el resultado 0,50 y edad baja el resultado 0,30');
  });
});
