import {
  ExperimentDetail,
  ExperimentDetailDTO,
  ExperimentSummary,
  ExperimentSummaryDTO,
  LeaderboardRow,
  ProjectOverview,
  ProjectOverviewDTO,
  LeaderboardRowDTO,
  TrainingConfig,
  TrainingConfigDTO,
  TrainingOptions,
  TrainingOptionsDTO,
  TrainingProgress,
  TrainingProgressDTO,
} from '../../interfaces/experiment.interface';
import { MetricsMapper } from '../prediction/metrics.mapper';

export const DEFAULT_TRAINING_CONFIG: TrainingConfig = {
  presets: 'medium_quality',
  timeLimit: null,
  evalMetric: null,
  excludedModelTypes: [],
  testSize: 0.2,
  seed: 42,
  excludedColumns: [],
  predictionLength: null,
};

export class ExperimentMapper {
  static toConfigDTO(config: TrainingConfig): TrainingConfigDTO {
    return {
      presets: config.presets,
      time_limit: config.timeLimit,
      eval_metric: config.evalMetric,
      excluded_model_types: [...config.excludedModelTypes],
      test_size: config.testSize,
      seed: config.seed,
      excluded_columns: [...config.excludedColumns],
      prediction_length: config.predictionLength,
    };
  }

  static toConfigDomain(dto: Partial<TrainingConfigDTO> | null | undefined): TrainingConfig {
    const source = dto ?? {};
    return {
      presets: source.presets ?? DEFAULT_TRAINING_CONFIG.presets,
      timeLimit: source.time_limit ?? null,
      evalMetric: source.eval_metric ?? null,
      excludedModelTypes: source.excluded_model_types ?? [],
      testSize: source.test_size ?? DEFAULT_TRAINING_CONFIG.testSize,
      seed: source.seed ?? DEFAULT_TRAINING_CONFIG.seed,
      excludedColumns: source.excluded_columns ?? [],
      predictionLength: source.prediction_length ?? null,
    };
  }

  static toOptionsDomain(dto: TrainingOptionsDTO): TrainingOptions {
    return {
      defaults: ExperimentMapper.toConfigDomain(dto.defaults),
      defaultTimeLimit: {
        tabular: dto.default_time_limit.tabular,
        timeSeries: dto.default_time_limit.time_series,
      },
      presets: dto.presets,
      timeSeriesPresets: dto.time_series_presets,
      evalMetrics: dto.eval_metrics,
      modelFamilies: dto.model_families,
    };
  }

  static toProgressDomain(dto: TrainingProgressDTO | null | undefined): TrainingProgress | null {
    if (!dto) return null;
    return {
      stage: dto.stage,
      currentModel: dto.current_model,
      modelsDone: dto.models_done,
      modelsTotal: dto.models_total,
      elapsedSeconds: dto.elapsed_seconds,
      timeLimit: dto.time_limit,
      cancelRequested: dto.cancel_requested,
    };
  }

  static toSummaryDomain(dto: ExperimentSummaryDTO): ExperimentSummary {
    return {
      id: dto.id,
      projectId: dto.project_id,
      status: dto.status,
      config: ExperimentMapper.toConfigDomain(dto.config),
      problemType: dto.problem_type,
      bestModel: dto.best_model,
      mainMetric: dto.main_metric,
      errorMessage: dto.error_message,
      createdAt: new Date(dto.created_at),
      fitSeconds: dto.fit_seconds,
      isActive: dto.is_active,
    };
  }

  static toLeaderboardRow(dto: LeaderboardRowDTO): LeaderboardRow {
    return {
      model: dto.model,
      scoreTest: dto.score_test ?? null,
      scoreVal: dto.score_val ?? null,
      evalMetric: dto.eval_metric ?? null,
      fitTime: dto.fit_time ?? null,
      predTimeTest: dto.pred_time_test ?? null,
    };
  }

  static toDetailDomain(dto: ExperimentDetailDTO): ExperimentDetail {
    return {
      ...ExperimentMapper.toSummaryDomain(dto),
      metrics: dto.metrics ? MetricsMapper.toMetricsDomain(dto.metrics) : null,
      leaderboard: (dto.leaderboard ?? []).map((row) => ExperimentMapper.toLeaderboardRow(row)),
      featureImportance: dto.feature_importance ?? {},
      predictionSeconds: dto.prediction_seconds ?? null,
    };
  }

  static toProjectOverview(dto: ProjectOverviewDTO): ProjectOverview {
    return {
      id: dto.id,
      name: dto.name,
      status: dto.status,
      problemType: dto.problem_type,
      criticality: dto.criticality,
      openmlTaskId: dto.openml_task_id,
      activeExperimentId: dto.active_experiment_id,
      hasTestFile: dto.has_test_file ?? false,
      experiments: dto.experiments,
      readyExperiments: dto.ready_experiments,
    };
  }
}
