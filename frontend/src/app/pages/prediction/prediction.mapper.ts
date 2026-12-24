import {
  DataColumnDefinition,
  DataColumnDefinitionDTO,
} from '../../core/interfaces/column-def.interface';
import {
  BatchPredictionResponse,
  BatchPredictionResponseDTO,
  BatchPredictionRow,
  BatchPredictionRowDTO,
  PredictionModel,
  PredictionModelDTO,
  PredictionResponse,
  PredictionResponseDTO,
  ShapData,
  ShapDataDTO,
  ShapExplanation,
  ShapExplanationDTO,
  SinglePrediction,
  SinglePredictionDTO,
  BestModelResponse,
  BestModelResponseDTO,
} from '../../core/interfaces/prediction.interface';

export class PredictionMapper {
  static toPredictionModelDomain(dto: PredictionModelDTO): PredictionModel {
    return {
      id: dto.id,
      name: dto.name,
      status: dto.status,
      criticality: dto.criticality,
      problemType: dto.problem_type,
      openmlTaskId: dto.openml_task_id ?? null,
      datasetDescription: dto.dataset_description ?? null,
      datasetAttributes: dto.dataset_attributes || [],
    };
  }

  static toPredictionModelDomainList(dtoList: PredictionModelDTO[]): PredictionModel[] {
    return dtoList.map((dto) => this.toPredictionModelDomain(dto));
  }

  static toPredictionResponseDomain(dto: PredictionResponseDTO): PredictionResponse {
    return {
      projectId: dto.project_id,
      prediction: dto.prediction,
    };
  }

  static toBatchPredictionRowDomain(dto: BatchPredictionRowDTO): BatchPredictionRow {
    return {
      rowId: dto.row_id,
      prediction: dto.prediction,
      originalData: dto.original_data,
      confidence: dto.confidence ?? null,
      lowConfidence: dto.low_confidence ?? false,
      lower: dto.lower ?? null,
      upper: dto.upper ?? null,
      outOfRange: dto.out_of_range ?? [],
    };
  }

  static toSinglePredictionDomain(dto: SinglePredictionDTO): SinglePrediction {
    return {
      ...this.toBatchPredictionRowDomain(dto),
      probabilities: dto.probabilities ?? null,
    };
  }

  static toBatchPredictionResponseDomain(dto: BatchPredictionResponseDTO): BatchPredictionResponse {
    return {
      projectId: dto.project_id,
      totalRows: dto.total_rows,
      predictions: dto.predictions.map((row) => this.toBatchPredictionRowDomain(row)),
    };
  }

  static toShapExplanationDomain(dto: ShapExplanationDTO): ShapExplanation {
    return {
      feature: dto.feature,
      originalValue: dto.original_value,
      contribution: dto.contribution,
    };
  }

  static toShapDataDomain(dto: ShapDataDTO): ShapData {
    return {
      baseValue: dto.base_value,
      explainedClass: dto.explained_class ?? null,
      explanations: dto.explanations.map((item) => this.toShapExplanationDomain(item)),
    };
  }

  static toDataColumnDefinitionDomain(dto: DataColumnDefinitionDTO[]): DataColumnDefinition[] {
    return dto.map((item) => ({
      columnName: item.column_name,
      description: item.user_description,
      isTarget: item.is_target,
      isTimeColumn: item.is_time_column ?? false,
      isIdColumn: item.is_id_column ?? false,
    }));
  }

  static toBestModelDomain(dto: BestModelResponseDTO): BestModelResponse {
    return {
      bestModel: dto.best_model ?? null,
    };
  }
}
