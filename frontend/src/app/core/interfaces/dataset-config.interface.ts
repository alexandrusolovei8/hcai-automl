import { ColumnDefinition } from './column-def.interface';
import { TrainingProgress, TrainingProgressDTO } from './experiment.interface';

export type DatasetSourceType = 'file' | 'openml' | 'two_files';

export interface DatasetConfigAnalysisDTO {
  columns: string[];
  file_path: string;
}

export interface OpenMLColumnsDTO {
  columns: string[];
  label_column: string;
  columns_info?: OpenMLColumnInfoDTO[];
  dataset_description?: string | null;
}

export interface OpenMLColumnInfoDTO {
  name: string;
  description: string | null;
}

export interface ColumnDictionaryDTO {
  column_name: string;
  user_description: string;
  is_target: boolean;
  is_time_column?: boolean;
  is_id_column?: boolean;
}

export interface ProjectCreateDTO {
  name: string;
  scope: string;
  criticality: string;
  problem_type: string;
  file_path: string;
  test_file_path?: string | null;
  openml_task_id?: number | null;
  dataset_description?: string | null;
  columns: ColumnDictionaryDTO[];
}

export interface ProjectConfigResponseDTO {
  status: string;
  project_id: number;
  columns_saved: number;
  message: string;
}

export interface TrainingStartResponseDTO {
  message: string;
  project_id: number;
  experiment_id: number;
  status: string;
}

export interface TrainingStatusResponseDTO {
  project_id: number;
  experiment_id?: number | null;
  status: string;
  problem_type?: string | null;
  error_message?: string | null;
  progress?: TrainingProgressDTO | null;
}

export interface DatasetConfigAnalysis {
  columnNames: string[];
  datasetPath: string;
}

export interface OpenMLColumnsAnalysis {
  columnNames: string[];
  labelColumn: string;
  columnsInfo: OpenMLColumnInfo[];
  datasetDescription: string | null;
}

export interface OpenMLColumnInfo {
  name: string;
  description: string | null;
}

export interface ProjectConfiguration {
  name: string;
  scope: string;
  criticality: string;
  problemType: string;
  filePath: string;
  testFilePath?: string | null;
  openmlTaskId?: number | null;
  datasetDescription?: string | null;
  columns: ColumnDefinition[];
}

export interface SaveConfigResult {
  status: string;
  projectId: number;
  columnsSaved: number;
  message: string;
}

export interface TrainingResult {
  message: string;
  projectId: number;
  experimentId: number;
  status: string;
}

export interface TrainingStatus {
  projectId: number;
  experimentId: number | null;
  status: string;
  problemType: string | null;
  errorMessage: string | null;
  progress: TrainingProgress | null;
}
