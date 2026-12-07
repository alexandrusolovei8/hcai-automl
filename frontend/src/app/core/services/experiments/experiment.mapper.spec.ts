import { ExperimentMapper, DEFAULT_TRAINING_CONFIG } from './experiment.mapper';

describe('ExperimentMapper', () => {
  it('round-trips a configuration through the API format', () => {
    const config = {
      ...DEFAULT_TRAINING_CONFIG,
      presets: 'high_quality' as const,
      timeLimit: 600,
      evalMetric: 'f1',
      excludedModelTypes: ['NN_TORCH' as const],
      excludedColumns: ['id_cliente'],
    };
    const dto = ExperimentMapper.toConfigDTO(config);
    expect(dto.time_limit).toBe(600);
    expect(dto.excluded_columns).toEqual(['id_cliente']);
    expect(ExperimentMapper.toConfigDomain(dto)).toEqual(config);
  });

  it('fills the defaults for experiments created before configs existed', () => {
    expect(ExperimentMapper.toConfigDomain({})).toEqual(DEFAULT_TRAINING_CONFIG);
  });

  it('maps an experiment summary', () => {
    const summary = ExperimentMapper.toSummaryDomain({
      id: 3,
      project_id: 1,
      status: 'ready',
      config: { presets: 'good_quality', seed: 7 },
      seed: 7,
      problem_type: 'binary',
      best_model: 'LightGBM',
      main_metric: { metric: 'roc_auc', value: 0.91, higher_is_better: true },
      error_message: null,
      created_at: '2026-12-02T10:00:00Z',
      started_at: null,
      finished_at: null,
      fit_seconds: 42.5,
      is_active: true,
    });
    expect(summary.config.presets).toBe('good_quality');
    expect(summary.config.seed).toBe(7);
    expect(summary.createdAt.toISOString()).toBe('2026-12-02T10:00:00.000Z');
    expect(summary.isActive).toBe(true);
  });
});
