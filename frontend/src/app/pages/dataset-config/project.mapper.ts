import {
  ProjectConfiguration,
  ProjectCreateDTO,
  ProjectConfigResponseDTO,
  SaveConfigResult,
  TrainingStartResponseDTO,
  TrainingResult,
} from '../../core/interfaces/dataset-config.interface';
import { ColumnDefinition } from '../../core/interfaces/column-def.interface';
import { LoadedSample, LoadedSampleDTO } from '../../core/interfaces/sample-dataset.interface';

export class ProjectMapper {
  static toProjectCreateDTO(domain: ProjectConfiguration): ProjectCreateDTO {
    return {
      name: domain.name,
      scope: domain.scope,
      criticality: domain.criticality,
      problem_type: domain.problemType,
      file_path: domain.filePath,
      test_file_path: domain.testFilePath ?? null,
      openml_task_id: domain.openmlTaskId ?? null,
      dataset_description: domain.datasetDescription ?? null,
      columns: domain.columns.map((col: ColumnDefinition) => ({
        column_name: col.columnName,
        user_description: col.userDescription,
        is_target: col.isTarget,
        is_time_column: col.isTimeColumn,
        is_id_column: col.isIdColumn,
      })),
    };
  }

  static toLoadedSample(dto: LoadedSampleDTO): LoadedSample {
    return {
      datasetPath: dto.file_path,
      name: dto.name,
      scope: dto.scope,
      criticality: dto.criticality,
      problemType: dto.problem_type,
      timeLimit: dto.time_limit,
      columns: dto.columns.map((column) => ({
        columnName: column.column_name,
        userDescription: column.user_description,
        isTarget: column.is_target,
        isTimeColumn: column.is_time_column ?? false,
        isIdColumn: column.is_id_column ?? false,
      })),
    };
  }

  static toSaveConfigResultDomain(dto: ProjectConfigResponseDTO): SaveConfigResult {
    return {
      status: dto.status,
      projectId: dto.project_id,
      columnsSaved: dto.columns_saved,
      message: dto.message,
    };
  }

  static toTrainingResultDomain(dto: TrainingStartResponseDTO): TrainingResult {
    return {
      message: dto.message,
      projectId: dto.project_id,
      experimentId: dto.experiment_id,
      status: dto.status,
    };
  }
}
