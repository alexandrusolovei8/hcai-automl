import {
  OpenMLColumnsAnalysis,
  OpenMLColumnsDTO,
} from '../../core/interfaces/dataset-config.interface';

export class OpenMLColumnsMapper {
  static mapToDomain(dto: OpenMLColumnsDTO): OpenMLColumnsAnalysis {
    return {
      columnNames: dto.columns || [],
      labelColumn: dto.label_column || '',
      columnsInfo: (dto.columns_info || []).map((item) => ({
        name: item.name,
        description: item.description ?? null,
      })),
      datasetDescription: dto.dataset_description ?? null,
    };
  }
}
