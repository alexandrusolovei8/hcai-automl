import { ColumnDefinition, ColumnDefinitionDTO } from './column-def.interface';

export interface SampleDataset {
  key: string;
  title: string;
  summary: string;
  icon: string;
  problem_type: string;
  rows: number;
  /** What the example is good for showing. */
  highlight: string;
}

export interface LoadedSampleDTO {
  key: string;
  file_path: string;
  name: string;
  scope: string;
  criticality: string;
  problem_type: string;
  columns: ColumnDefinitionDTO[];
  time_limit: number | null;
}

/** The project form of a bundled example, already filled in. */
export interface LoadedSample {
  datasetPath: string;
  name: string;
  scope: string;
  criticality: string;
  problemType: string;
  columns: ColumnDefinition[];
  timeLimit: number | null;
}
