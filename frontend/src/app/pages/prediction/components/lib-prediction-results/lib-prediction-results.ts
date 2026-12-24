import { MatIconModule } from '@angular/material/icon';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { BatchPredictionRow } from '../../../../core/interfaces/prediction.interface';
import { DataColumnDefinition } from '../../../../core/interfaces/column-def.interface';
import { LibCriticalityAlert } from '../../../../shared/components/lib-criticality-alert/lib-criticality-alert';
import { LibDataDictionary } from '../lib-data-dictionary/lib-data-dictionary';
import { LibDatasetSummaryCard } from '../lib-dataset-summary-card/lib-dataset-summary-card';
import { LibPredictionCsvExport } from '../lib-prediction-csv-export/lib-prediction-csv-export';
import { LibPredictionTable } from '../lib-prediction-table/lib-prediction-table';
import { LibSourceBadge } from '../../../../shared/components/lib-source-badge/lib-source-badge';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-prediction-results',
  standalone: true,
  imports: [
    LibCriticalityAlert,
    LibDataDictionary,
    LibDatasetSummaryCard,
    LibPredictionCsvExport,
    LibPredictionTable,
    LibSourceBadge,
    MatIconModule,
  ],
  templateUrl: './lib-prediction-results.html',
  styleUrl: './lib-prediction-results.scss',
})
export class LibPredictionResults {
  @Input() criticality: string | null | undefined = null;
  @Input() dataDictionary: DataColumnDefinition[] = [];
  @Input() predictionResults: BatchPredictionRow[] = [];
  @Input() projectId: number | null = null;
  @Input() problemType: string | undefined;
  @Input() datasetDescription: string | null = null;
  @Input() datasetAttributes: { name: string; description: string }[] = [];
  @Input() isOpenML = false;
  @Input() openmlTaskId: number | null = null;

  @Input() explainingRowId: number | null = null;

  @Output() explainRow = new EventEmitter<number>();

  isTableExpanded = true;

  /** One line about predictions to double-check, or null when there are none. */
  get uncertaintySummary(): string | null {
    const low = this.predictionResults.filter((r) => r.lowConfidence).length;
    const outside = this.predictionResults.filter((r) => r.outOfRange.length > 0).length;
    const parts: string[] = [];
    if (low > 0) {
      parts.push(
        low === 1
          ? '1 predicción tiene baja confianza'
          : `${low} predicciones tienen baja confianza`,
      );
    }
    if (outside > 0) {
      parts.push(
        outside === 1
          ? '1 fila tiene valores que el modelo no vio al entrenar'
          : `${outside} filas tienen valores que el modelo no vio al entrenar`,
      );
    }
    return parts.length ? `${parts.join(' y ')}. Revísalas antes de fiarte de ellas.` : null;
  }

  get isTimeSeriesProblem(): boolean {
    return this.problemType === 'time_series';
  }

  get hasDataDictionaryContent(): boolean {
    return this.dataDictionary.some((entry) => entry.description?.trim());
  }

  togglePredictionTable(): void {
    this.isTableExpanded = !this.isTableExpanded;
  }
}
