export interface GroupRowDTO {
  group: string;
  train_rows: number;
  train_share: number;
  test_rows: number;
  test_share: number;
  metric: number | null;
  selection_rate: number | null;
  true_positive_rate: number | null;
  positives?: number | null;
  small: boolean;
  worst: boolean;
}

export interface GroupReportDTO {
  column: string;
  metric: 'accuracy' | 'mae';
  higher_is_better: boolean;
  positive_class: string | null;
  groups: GroupRowDTO[];
  demographic_parity_difference: number | null;
  equal_opportunity_difference: number | null;
}

export interface GroupAnalysisDTO {
  available: string[];
  suggested: string[];
  high_criticality: boolean;
  report: GroupReportDTO | null;
}

export interface GroupRow {
  group: string;
  trainRows: number;
  trainShare: number;
  testRows: number;
  testShare: number;
  metric: number | null;
  selectionRate: number | null;
  truePositiveRate: number | null;
  small: boolean;
  worst: boolean;
}

export interface GroupReport {
  column: string;
  metric: 'accuracy' | 'mae';
  higherIsBetter: boolean;
  positiveClass: string | null;
  groups: GroupRow[];
  demographicParityDifference: number | null;
  equalOpportunityDifference: number | null;
}

export interface GroupAnalysis {
  available: string[];
  suggested: string[];
  highCriticality: boolean;
  report: GroupReport | null;
}
