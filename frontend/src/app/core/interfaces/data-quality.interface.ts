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
  sampled_rows?: number | null;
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
  /** Set when the numbers come from a random sample of a large file. */
  sampledRows: number | null;
  columns: ColumnProfile[];
  warnings: DataQualityWarning[];
  tooSmall: boolean;
}
