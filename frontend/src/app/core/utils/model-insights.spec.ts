import { DEFAULT_TRAINING_CONFIG } from '../services/experiments/experiment.mapper';
import { LeaderboardRow } from '../interfaces/experiment.interface';
import {
  ComparableExperiment,
  comparabilityWarning,
  comparisonMetricRows,
  comparisonSentence,
  dataSourceKind,
  featureImportanceDiff,
  isErrorMetric,
  modelFamilyName,
  rankModels,
  sourceBadge,
} from './model-insights';

const holdout = {
  source: 'holdout' as const,
  rows: 200,
  trainRows: 800,
  testFraction: 0.2,
  predictionLength: null,
  fromTestFile: false,
  stratified: true,
};

function exp(
  id: number,
  metric: string,
  value: number,
  predictionSeconds: number | null,
  changes: Partial<ComparableExperiment> = {},
): ComparableExperiment {
  return {
    id,
    mainMetric: { metric, value, higher_is_better: !['rmse'].includes(metric) },
    predictionSeconds,
    config: DEFAULT_TRAINING_CONFIG,
    evaluation: holdout,
    ...changes,
  };
}

describe('sourceBadge', () => {
  it('marks model output as AI-generated and warns it can be wrong', () => {
    const badge = sourceBadge('ai');
    expect(badge.label).toBe('Generado por IA');
    expect(badge.description).toContain('Puede equivocarse');
  });

  it('names the OpenML task, and the user data otherwise', () => {
    expect(sourceBadge('openml', 31).description).toContain('tarea 31');
    expect(sourceBadge('user').label).toBe('Tus datos');
    expect(dataSourceKind(31)).toBe('openml');
    expect(dataSourceKind(null)).toBe('user');
  });
});

describe('modelFamilyName', () => {
  it('turns AutoGluon names into plain language', () => {
    expect(modelFamilyName('WeightedEnsemble_L2')).toContain('Combinación');
    expect(modelFamilyName('LightGBM_BAG_L1_FULL')).toContain('LightGBM');
    expect(modelFamilyName('Mystery')).toBe('Mystery');
  });
});

describe('rankModels', () => {
  const board: LeaderboardRow[] = [
    {
      model: 'B',
      scoreTest: 0.95,
      scoreVal: 0.9,
      evalMetric: 'accuracy',
      fitTime: 1,
      predTimeTest: 0.1,
    },
    {
      model: 'A',
      scoreTest: 0.9,
      scoreVal: 0.92,
      evalMetric: 'accuracy',
      fitTime: 2,
      predTimeTest: 0.2,
    },
    {
      model: 'C',
      scoreTest: 0.6,
      scoreVal: 0.5,
      evalMetric: 'accuracy',
      fitTime: 3,
      predTimeTest: 0.3,
    },
  ];

  it('keeps AutoGluon’s validation order, never the test order', () => {
    const ranked = rankModels(board, 'A', 2);
    expect(ranked.map((r) => r.model)).toEqual(['A', 'B']);
    expect(ranked[0].isChosen).toBe(true);
    expect(ranked[1].barPercent).toBe(100);
    expect(ranked[0].barPercent).toBe(95);
  });

  it('shows errors as positive values, shortest error with the longest bar', () => {
    const errors: LeaderboardRow[] = [
      {
        model: 'A',
        scoreTest: -50,
        scoreVal: -40,
        evalMetric: 'root_mean_squared_error',
        fitTime: null,
        predTimeTest: null,
      },
      {
        model: 'B',
        scoreTest: -100,
        scoreVal: -60,
        evalMetric: 'root_mean_squared_error',
        fitTime: null,
        predTimeTest: null,
      },
    ];
    const ranked = rankModels(errors, 'A');
    expect(ranked.map((r) => r.testValue)).toEqual([50, 100]);
    expect(ranked.map((r) => r.barPercent)).toEqual([100, 50]);
    expect(isErrorMetric('RMSE')).toBe(true);
    expect(isErrorMetric('roc_auc')).toBe(false);
  });
});

describe('comparisonSentence', () => {
  it('says how much better the best one is and what it costs', () => {
    expect(comparisonSentence([exp(2, 'roc_auc', 0.88, 0.1), exp(5, 'roc_auc', 0.911, 0.4)])).toBe(
      'El experimento 5 es el mejor: 3,1 puntos más de AUC ROC que el experimento 2, pero tarda 4× más en predecir que el experimento 2.',
    );
  });

  it('praises a model that is both better and faster', () => {
    expect(
      comparisonSentence([exp(1, 'accuracy', 0.8, 1), exp(2, 'accuracy', 0.9, 0.25)]),
    ).toContain('y además predice 4× más rápido que el experimento 1');
  });

  it('uses relative error for error metrics and lists three experiments', () => {
    const sentence = comparisonSentence([
      exp(1, 'rmse', 60, null),
      exp(2, 'rmse', 50, null),
      exp(3, 'rmse', 55, null),
    ]);
    expect(sentence).toBe(
      'El experimento 2 es el mejor: un error (RMSE) un 9 % menor que el experimento 3 y un error (RMSE) un 17 % menor que el experimento 1.',
    );
  });

  it('says when they are practically the same', () => {
    expect(comparisonSentence([exp(1, 'accuracy', 0.901, 0.1), exp(2, 'accuracy', 0.9, 0.5)])).toBe(
      'Todos rinden prácticamente igual en Exactitud (accuracy); el experimento 1 predice 5× más rápido que el experimento 2.',
    );
  });

  it('refuses to rank different metrics and needs two scored experiments', () => {
    expect(
      comparisonSentence([exp(1, 'accuracy', 0.9, null), exp(2, 'roc_auc', 0.9, null)]),
    ).toContain('no se miden con la misma métrica');
    expect(comparisonSentence([exp(1, 'accuracy', 0.9, null)])).toBeNull();
  });
});

describe('comparabilityWarning', () => {
  it('is silent for the same split', () => {
    expect(
      comparabilityWarning([exp(1, 'accuracy', 0.9, null), exp(2, 'accuracy', 0.8, null)]),
    ).toBeNull();
  });

  it('warns when the seed or test size changes the test rows', () => {
    const other = exp(2, 'accuracy', 0.8, null, {
      config: { ...DEFAULT_TRAINING_CONFIG, seed: 7 },
    });
    expect(comparabilityWarning([exp(1, 'accuracy', 0.9, null), other])).toContain('misma semilla');
  });

  it('warns when only one of the splits keeps the share of each class', () => {
    const older = exp(2, 'accuracy', 0.8, null, { evaluation: { ...holdout, stratified: false } });
    expect(comparabilityWarning([exp(1, 'accuracy', 0.9, null), older])).toContain(
      'versiones distintas',
    );
  });

  it('warns when the test sets come from different places', () => {
    const fromFile = exp(2, 'accuracy', 0.8, null, {
      evaluation: { ...holdout, source: 'test_file' },
    });
    expect(comparabilityWarning([exp(1, 'accuracy', 0.9, null), fromFile])).toContain(
      'conjuntos de test distintos',
    );
  });
});

describe('featureImportanceDiff', () => {
  it('puts the features the experiments disagree on first', () => {
    const rows = featureImportanceDiff([
      { edad: 0.3, ingresos: 0.1 },
      { edad: 0.31, ingresos: 0.4, ciudad: 0.05 },
    ]);
    expect(rows.map((r) => r.feature)).toEqual(['ingresos', 'edad', 'ciudad']);
    expect(rows[2].values).toEqual([null, 0.05]);
  });
});

describe('comparisonMetricRows', () => {
  it('keeps only the metrics some experiment has and marks a single winner', () => {
    const rows = comparisonMetricRows([
      { accuracy: 0.8, rocAuc: 0.9 },
      { accuracy: 0.85, rocAuc: 0.9 },
    ]);
    expect(rows.map((r) => r.label)).toEqual(['Exactitud (accuracy)', 'AUC ROC']);
    expect(rows[0].bestIndex).toBe(1);
    // A tie has no winner.
    expect(rows[1].bestIndex).toBeNull();
  });

  it('treats lower error as better and leaves gaps for missing values', () => {
    const rows = comparisonMetricRows([{ rmse: 3 }, null, { rmse: 2.5 }]);
    expect(rows).toHaveLength(1);
    expect(rows[0].bestIndex).toBe(2);
    expect(rows[0].values[1]).toBeNull();
  });
});
