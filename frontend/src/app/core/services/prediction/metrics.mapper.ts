import {
  EvaluationSet,
  EvaluationSetDTO,
  MetricsResponse,
  MetricsResponseDTO,
} from '../../interfaces/prediction.interface';

export class MetricsMapper {
  static toMetricsDomain(dto: MetricsResponseDTO): MetricsResponse {
    return {
      evaluation: dto.evaluation ? MetricsMapper.toEvaluationDomain(dto.evaluation) : undefined,
      accuracy: dto.accuracy,
      rocAuc: dto.roc_auc,
      rocCurve: dto.roc_curve,
      confusionMatrix: dto.confusion_matrix,
      classNames: dto.class_names,
      r2: dto.r2,
      rmse: dto.rmse,
      mae: dto.mae,
      mape: dto.mape,
      scatterData: dto.scatter_data,
      errorHistogram: dto.error_histogram,
      timeSeriesData: dto.time_series_data,
    };
  }

  static toEvaluationDomain(dto: EvaluationSetDTO): EvaluationSet {
    return {
      source: dto.source,
      rows: dto.rows,
      trainRows: dto.train_rows ?? null,
      testFraction: dto.test_fraction ?? null,
      predictionLength: dto.prediction_length ?? null,
      fromTestFile: dto.test_file ?? false,
      stratified: dto.stratified ?? false,
    };
  }
}
