import { TrainingConfig, TrainingProgress } from '../interfaces/experiment.interface';
import { DEFAULT_TRAINING_CONFIG } from '../services/experiments/experiment.mapper';
import {
  ConfigContext,
  describeConfig,
  formatDuration,
  trainingConfigWarnings,
  trainingProgressPercent,
  trainingProgressText,
} from './training-config';

const tabular: ConfigContext = {
  isTimeSeries: false,
  defaultTimeLimit: 120,
  modelFamilies: ['GBM', 'CAT', 'XGB', 'RF'],
  featureCount: 6,
  usesHoldout: true,
};

function config(changes: Partial<TrainingConfig> = {}): TrainingConfig {
  return { ...DEFAULT_TRAINING_CONFIG, ...changes };
}

describe('trainingConfigWarnings', () => {
  it('has nothing to say about the defaults', () => {
    expect(trainingConfigWarnings(config(), tabular)).toEqual([]);
  });

  it('warns when a slow preset gets too little time, and says what to do', () => {
    const [warning] = trainingConfigWarnings(
      config({ presets: 'best_quality', timeLimit: 120 }),
      tabular,
    );
    expect(warning).toContain('puede ser peor que con calidad media');
    expect(warning).toContain('Sube el tiempo a 15 min');
    expect(
      trainingConfigWarnings(config({ presets: 'best_quality', timeLimit: 900 }), tabular),
    ).toEqual([]);
  });

  it('uses the default time limit when none is chosen', () => {
    expect(trainingConfigWarnings(config({ presets: 'good_quality' }), tabular)).toHaveLength(1);
  });

  it('flags excluding every family or all but one', () => {
    expect(
      trainingConfigWarnings(
        config({ excludedModelTypes: ['GBM', 'CAT', 'XGB', 'RF'] }),
        tabular,
      )[0],
    ).toContain('no quedaría nada que entrenar');
    expect(
      trainingConfigWarnings(config({ excludedModelTypes: ['GBM', 'CAT', 'XGB'] }), tabular)[0],
    ).toContain('Solo queda una familia');
  });

  it('flags unusual test sizes only for an automatic split', () => {
    expect(trainingConfigWarnings(config({ testSize: 0.5 }), tabular)[0]).toContain('50 %');
    expect(trainingConfigWarnings(config({ testSize: 0.1 }), tabular)[0]).toContain('menos fiable');
    expect(
      trainingConfigWarnings(config({ testSize: 0.5 }), { ...tabular, usesHoldout: false }),
    ).toEqual([]);
  });

  it('flags excluding half of the columns or more', () => {
    expect(
      trainingConfigWarnings(config({ excludedColumns: ['a', 'b', 'c'] }), tabular)[0],
    ).toContain('Excluyes 3 de 6 columnas');
    expect(trainingConfigWarnings(config({ excludedColumns: ['a'] }), tabular)).toEqual([]);
  });

  it('flags long horizons for time series', () => {
    const series = { ...tabular, isTimeSeries: true, defaultTimeLimit: 200 };
    expect(trainingConfigWarnings(config({ predictionLength: 20 }), series)[0]).toContain(
      '20 pasos',
    );
  });
});

describe('training progress', () => {
  const progress: TrainingProgress = {
    stage: 'fitting',
    currentModel: 'CatBoost',
    modelsDone: 3,
    modelsTotal: 12,
    elapsedSeconds: 30,
    timeLimit: 120,
    cancelRequested: false,
  };

  it('describes the stage, models and time', () => {
    expect(trainingProgressText(progress)).toBe(
      'Entrenando modelos · 3 de ≈12 modelos · ahora: CatBoost · 30 s de 2 min como máximo',
    );
  });

  it('takes the larger of model and time progress and never reaches 100 while running', () => {
    expect(trainingProgressPercent(progress)).toBe(25);
    expect(trainingProgressPercent({ ...progress, modelsDone: 9 })).toBe(75);
    expect(trainingProgressPercent({ ...progress, elapsedSeconds: 500 })).toBe(95);
    expect(trainingProgressPercent({ ...progress, stage: 'metrics' })).toBe(95);
  });

  it('has no percentage before the training starts', () => {
    expect(trainingProgressPercent(null)).toBeNull();
    expect(trainingProgressText(null)).toContain('Esperando');
  });
});

describe('formatting', () => {
  it('formats durations in minutes and seconds', () => {
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(120)).toBe('2 min');
    expect(formatDuration(90.4)).toBe('1 min 30 s');
  });

  it('describes a configuration in one line', () => {
    expect(
      describeConfig(
        config({ presets: 'good_quality', evalMetric: 'f1', excludedModelTypes: ['NN_TORCH'] }),
        120,
      ),
    ).toBe('Calidad buena · 2 min máx. · optimiza F1 · sin NN_TORCH · semilla 42');
  });
});
