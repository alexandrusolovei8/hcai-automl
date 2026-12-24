import { ExperimentDetail } from '../interfaces/experiment.interface';
import { GroupReport } from '../interfaces/fairness.interface';
import { DEFAULT_TRAINING_CONFIG } from '../services/experiments/experiment.mapper';
import { escapeMarkdown, modelCardFilename, modelCardMarkdown } from './model-card-markdown';

const experiment: ExperimentDetail = {
  id: 7,
  projectId: 5,
  status: 'ready',
  config: { ...DEFAULT_TRAINING_CONFIG, excludedColumns: ['sexo'] },
  problemType: 'binary',
  bestModel: 'WeightedEnsemble_L2',
  mainMetric: { metric: 'roc_auc', value: 0.912, higher_is_better: true },
  errorMessage: null,
  createdAt: new Date(2026, 11, 2),
  fitSeconds: 75,
  isActive: true,
  metrics: {
    accuracy: 0.8,
    rocAuc: 0.912,
    evaluation: {
      source: 'holdout',
      rows: 200,
      trainRows: 800,
      testFraction: 0.2,
      predictionLength: null,
      fromTestFile: false,
      stratified: true,
    },
  },
  leaderboard: [
    {
      model: 'WeightedEnsemble_L2',
      scoreTest: 0.91,
      scoreVal: 0.93,
      evalMetric: 'roc_auc',
      fitTime: 1,
      predTimeTest: 0.1,
    },
  ],
  featureImportance: { edad: 0.05, 'ingresos|mes': 0.2 },
  predictionSeconds: 0.5,
};

const report: GroupReport = {
  column: 'sexo',
  metric: 'accuracy',
  higherIsBetter: true,
  positiveClass: 'sí',
  demographicParityDifference: 0.25,
  equalOpportunityDifference: 0.05,
  groups: [
    { group: 'mujer', metric: 0.7, selectionRate: 0.4, truePositiveRate: 0.6, worst: true },
    { group: 'hombre', metric: 0.85, selectionRate: 0.15, truePositiveRate: 0.65, worst: false },
  ].map((g) => ({
    ...g,
    trainRows: 400,
    trainShare: 0.5,
    testRows: 100,
    testShare: 0.5,
    small: false,
  })),
};

const card = (changes: Partial<Parameters<typeof modelCardMarkdown>[0]> = {}) =>
  modelCardMarkdown({
    experiment,
    projectName: 'Riesgo | crédito',
    openmlTaskId: null,
    fairness: [report],
    exportedAt: new Date(2026, 11, 24),
    ...changes,
  });

describe('modelCardMarkdown', () => {
  it('has the results with the rows they come from, the ranking and the limits', () => {
    const text = card();
    expect(text).toContain('# Ficha del modelo: Riesgo \\| crédito');
    expect(text).toContain('| AUC ROC | 0,912 |');
    expect(text).toContain('el 20 % de tus datos (200 filas)');
    expect(text).toContain('| `WeightedEnsemble_L2` | 0,93 | 0,91 | sí |');
    expect(text).toContain('## Limitaciones');
    expect(text).toContain('Columnas excluidas: sexo.');
    expect(text).not.toContain('undefined');
  });

  it('lists the most important variables first and escapes their names', () => {
    const text = card();
    expect(text.indexOf('ingresos\\|mes')).toBeGreaterThan(-1);
    expect(text.indexOf('ingresos\\|mes')).toBeLessThan(text.indexOf('| edad |'));
  });

  it('includes the fairness report of each sensitive column', () => {
    const text = card();
    expect(text).toContain('### Por «sexo»');
    expect(text).toContain('| mujer | 100 | 70 % | 40 % | 60 % |');
    expect(text).toContain('25 % (diferencia grande)');
  });

  it('tells "nothing found" from "could not be loaded"', () => {
    expect(card({ fairness: [] })).toContain('Eso no demuestra que el modelo sea justo');
    expect(card({ fairness: null })).toContain('No se pudo cargar el análisis por grupos');
  });
});

describe('modelCardFilename', () => {
  it('makes a safe file name', () => {
    expect(modelCardFilename('Riesgo / Crédito 2026', 7)).toBe(
      'model-card-riesgo-credito-2026-7.md',
    );
    expect(modelCardFilename('***', 7)).toBe('model-card-modelo-7.md');
  });
});

describe('escapeMarkdown', () => {
  it('neutralises markup and line breaks', () => {
    expect(escapeMarkdown('a|b\n<img> [x](y)')).toBe('a\\|b \\<img\\> \\[x\\](y)');
  });
});
