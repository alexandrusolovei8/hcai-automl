export interface PredictionModelDTO {
  id: number;
  name: string;
  status: string;
  criticality: string;
  problem_type: string;
  openml_task_id?: number | null;
  dataset_description?: string | null;
  dataset_attributes?: DatasetAttributeItemDTO[];
}

export interface PredictionModel {
  id: number;
  name: string;
  status: string;
  criticality: string;
  problemType: string;
  openmlTaskId?: number | null;
  datasetDescription?: string | null;
  datasetAttributes?: DatasetAttributeItem[];
}

export interface DatasetAttributeItemDTO {
  name: string;
  description: string;
}

export interface DatasetAttributeItem {
  name: string;
  description: string;
}

export interface PredictionResponseDTO {
  project_id: number;
  prediction: string;
}

export interface PredictionResponse {
  projectId: number;
  prediction: string;
}

export interface BatchPredictionRowDTO {
  row_id: number;
  prediction: string;
  original_data: Record<string, unknown>;
  confidence?: number | null;
  low_confidence?: boolean;
  lower?: number | null;
  upper?: number | null;
  out_of_range?: string[];
}

export interface BatchPredictionRow {
  rowId: number;
  prediction: string;
  originalData: Record<string, unknown>;
  /** Classification: probability of the predicted class. */
  confidence: number | null;
  lowConfidence: boolean;
  /** Time series: 80 % band. */
  lower: number | null;
  upper: number | null;
  /** Values the model never saw when training. */
  outOfRange: string[];
}

export interface ShapCostDTO {
  estimated_seconds: number | null;
  slow: boolean;
  reasons: string[];
}

export interface ShapCost {
  estimatedSeconds: number | null;
  slow: boolean;
  reasons: string[];
}

export interface BatchPredictionResponseDTO {
  project_id: number;
  total_rows: number;
  predictions: BatchPredictionRowDTO[];
}

export interface BatchPredictionResponse {
  projectId: number;
  totalRows: number;
  predictions: BatchPredictionRow[];
}

export interface ShapExplanationDTO {
  feature: string;
  original_value: string | number | boolean | null;
  contribution: number;
}

export interface ShapExplanation {
  feature: string;
  originalValue: string | number | boolean | null;
  contribution: number;
}

export interface ShapDataDTO {
  base_value: number;
  explained_class?: string | null;
  explanations: ShapExplanationDTO[];
}

export interface ShapData {
  baseValue: number;
  explainedClass?: string | null;
  explanations: ShapExplanation[];
}

export type EvaluationSource = 'holdout' | 'test_file' | 'openml' | 'last_steps';

/** Which data the metrics were computed on (absent for models trained before it was stored). */
export interface EvaluationSetDTO {
  split: 'test';
  source: EvaluationSource;
  rows: number;
  train_rows?: number;
  test_fraction?: number | null;
  prediction_length?: number;
  test_file?: boolean;
}

export interface EvaluationSet {
  source: EvaluationSource;
  rows: number;
  trainRows: number | null;
  testFraction: number | null;
  predictionLength: number | null;
  fromTestFile: boolean;
}

export interface MetricsResponseDTO {
  evaluation?: EvaluationSetDTO;
  accuracy?: number;
  roc_auc?: number;
  roc_curve?: {
    fpr: number[];
    tpr: number[];
  };
  confusion_matrix?: number[][];
  class_names?: string[];
  r2?: number;
  rmse?: number;
  mae?: number;
  mape?: number;
  scatter_data?: {
    actual: number[];
    predicted: number[];
  };
  error_histogram?: number[];
  time_series_data?: {
    time: string[];
    actual: number[];
    predicted: number[];
  };
}

export interface MetricsResponse {
  evaluation?: EvaluationSet;
  accuracy?: number;
  rocAuc?: number;
  rocCurve?: {
    fpr: number[];
    tpr: number[];
  };
  confusionMatrix?: number[][];
  classNames?: string[];
  r2?: number;
  rmse?: number;
  mae?: number;
  mape?: number;
  scatterData?: {
    actual: number[];
    predicted: number[];
  };
  errorHistogram?: number[];
  timeSeriesData?: {
    time: string[];
    actual: number[];
    predicted: number[];
  };
}

export interface BestModelResponseDTO {
  best_model: string | null;
}

export interface BestModelResponse {
  bestModel: string | null;
}
