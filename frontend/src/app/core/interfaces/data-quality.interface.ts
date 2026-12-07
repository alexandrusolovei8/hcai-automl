export type DataQualityCode = 'nulls' | 'imbalance' | 'rare_categories' | 'outliers' | 'likely_id';

export interface DataQualityRequest {
  filePath: string | null;
  openmlTaskId: number | null;
  target: string | null;
  problemType: string | null;
  skipColumns: string[];
}

export interface ColumnProfileDTO {
  name: string;
  kind: 'numeric' | 'categorical';
  nulls: number;
  null_fraction: number;
  unique: number;
}

export interface DataQualityWarningDTO {
  code: DataQualityCode;
  column: string | null;
  severity: 'info' | 'warning';
  title: string;
  message: string;
  action: string;
}

export interface DataQualityReportDTO {
  rows: number;
  columns: ColumnProfileDTO[];
  warnings: DataQualityWarningDTO[];
  too_small: boolean;
}

export interface ColumnProfile {
  name: string;
  kind: 'numeric' | 'categorical';
  nulls: number;
  nullFraction: number;
  unique: number;
}

export type DataQualityWarning = DataQualityWarningDTO;

export interface DataQualityReport {
  rows: number;
  columns: ColumnProfile[];
  warnings: DataQualityWarning[];
  tooSmall: boolean;
}
