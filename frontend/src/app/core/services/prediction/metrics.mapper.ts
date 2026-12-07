import { MetricsResponse, MetricsResponseDTO } from '../../interfaces/prediction.interface';

export class MetricsMapper {
  static toMetricsDomain(dto: MetricsResponseDTO): MetricsResponse {
    return {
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
}
