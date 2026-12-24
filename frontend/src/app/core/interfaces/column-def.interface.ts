export interface ColumnDefinitionDTO {
  column_name: string;
  user_description: string;
  is_target: boolean;
  is_time_column?: boolean;
  is_id_column?: boolean;
  user_value?: string;
}

export interface ColumnDefinition {
  columnName: string;
  userDescription: string;
  isTarget: boolean;
  isTimeColumn?: boolean;
  isIdColumn?: boolean;
  userValue?: string;
}

export interface DataColumnDefinitionDTO {
  column_name: string;
  user_description: string;
  is_target: boolean;
  is_time_column?: boolean;
  is_id_column?: boolean;
}

export interface DataColumnDefinition {
  columnName: string;
  description: string;
  isTarget: boolean;
  isTimeColumn?: boolean;
  isIdColumn?: boolean;
}
