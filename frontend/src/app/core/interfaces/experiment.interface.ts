import { MetricsResponse, MetricsResponseDTO } from './prediction.interface';

export type Presets = 'medium_quality' | 'good_quality' | 'high_quality' | 'best_quality';
export type ModelFamily = 'GBM' | 'CAT' | 'XGB' | 'RF' | 'XT' | 'NN_TORCH' | 'FASTAI';
export type ExperimentStatus = 'pending' | 'training' | 'ready' | 'failed' | 'cancelled';
export type TrainingStage = 'preprocessing' | 'fitting' | 'ensembling' | 'metrics';
export type ProblemKind = 'binary' | 'multiclass' | 'regression' | 'time_series';

export interface TrainingConfigDTO {
  presets: Presets;
  time_limit: number | null;
  eval_metric: string | null;
  excluded_model_types: ModelFamily[];
  test_size: number;
  seed: number;
  excluded_columns: string[];
  prediction_length: number | null;
}

export interface TrainingConfig {
  presets: Presets;
  timeLimit: number | null;
  evalMetric: string | null;
  excludedModelTypes: ModelFamily[];
  testSize: number;
  seed: number;
  excludedColumns: string[];
  predictionLength: number | null;
}

export interface TrainingOptionsDTO {
  defaults: TrainingConfigDTO;
  default_time_limit: { tabular: number; time_series: number };
  presets: Presets[];
  time_series_presets: Presets[];
  eval_metrics: Record<ProblemKind, string[]>;
  model_families: ModelFamily[];
}

export interface TrainingOptions {
  defaults: TrainingConfig;
  defaultTimeLimit: { tabular: number; timeSeries: number };
  presets: Presets[];
  timeSeriesPresets: Presets[];
  evalMetrics: Record<ProblemKind, string[]>;
  modelFamilies: ModelFamily[];
}

export interface TrainingProgressDTO {
  stage: TrainingStage | null;
  current_model: string | null;
  models_done: number;
  models_total: number | null;
  elapsed_seconds: number | null;
  time_limit: number | null;
  cancel_requested: boolean;
}

export interface TrainingProgress {
  stage: TrainingStage | null;
  currentModel: string | null;
  modelsDone: number;
  modelsTotal: number | null;
  elapsedSeconds: number | null;
  timeLimit: number | null;
  cancelRequested: boolean;
}

export interface MainMetric {
  metric: string;
  value: number;
  higher_is_better: boolean;
}

export interface ExperimentSummaryDTO {
  id: number;
  project_id: number;
  status: ExperimentStatus;
  config: Partial<TrainingConfigDTO>;
  seed: number | null;
  problem_type: string | null;
  best_model: string | null;
  main_metric: MainMetric | null;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  fit_seconds: number | null;
  is_active: boolean;
}

export interface LeaderboardRowDTO {
  model: string;
  score_test?: number | null;
  score_val?: number | null;
  eval_metric?: string;
  fit_time?: number | null;
  pred_time_test?: number | null;
  stack_level?: number;
}

export interface ExperimentDetailDTO extends ExperimentSummaryDTO {
  metrics: MetricsResponseDTO | null;
  leaderboard: LeaderboardRowDTO[] | null;
  feature_importance?: Record<string, number> | null;
  prediction_seconds?: number | null;
}

export interface ProjectOverviewDTO {
  id: number;
  name: string;
  status: string;
  problem_type: string | null;
  criticality: string | null;
  openml_task_id: number | null;
  active_experiment_id: number | null;
  has_test_file?: boolean;
  experiments: number;
  ready_experiments: number;
}

export interface ProjectOverview {
  id: number;
  name: string;
  status: string;
  problemType: string | null;
  criticality: string | null;
  openmlTaskId: number | null;
  activeExperimentId: number | null;
  hasTestFile?: boolean;
  experiments: number;
  readyExperiments: number;
}

/** A training of the user that is queued or running now. */
export interface ActiveTrainingDTO {
  project_id: number;
  project_name: string;
  experiment_id: number;
  status: ExperimentStatus;
}

export interface ActiveTraining {
  projectId: number;
  projectName: string;
  experimentId: number;
}

export interface ExperimentSummary {
  id: number;
  projectId: number;
  status: ExperimentStatus;
  config: TrainingConfig;
  problemType: string | null;
  bestModel: string | null;
  mainMetric: MainMetric | null;
  errorMessage: string | null;
  createdAt: Date;
  fitSeconds: number | null;
  isActive: boolean;
}

export interface LeaderboardRow {
  model: string;
  scoreTest: number | null;
  scoreVal: number | null;
  evalMetric: string | null;
  fitTime: number | null;
  predTimeTest: number | null;
}

export interface ExperimentDetail extends ExperimentSummary {
  metrics: MetricsResponse | null;
  leaderboard: LeaderboardRow[];
  featureImportance: Record<string, number>;
  predictionSeconds: number | null;
}
