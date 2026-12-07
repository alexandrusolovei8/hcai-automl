import {
  DatasetConfigAnalysis,
  DatasetConfigAnalysisDTO,
} from '../../core/interfaces/dataset-config.interface';

export class DatasetConfigColumnsAndPathMapper {
  static mapToDomain(dto: DatasetConfigAnalysisDTO): DatasetConfigAnalysis {
    return {
      columnNames: dto.columns || [],
      datasetPath: dto.file_path || '',
    };
  }
}
