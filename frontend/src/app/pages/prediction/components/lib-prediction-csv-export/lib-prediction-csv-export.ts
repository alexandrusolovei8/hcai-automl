import { Component, Input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { BatchPredictionRow } from '../../../../core/interfaces/prediction.interface';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-prediction-csv-export',
  standalone: true,
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './lib-prediction-csv-export.html',
  styleUrl: './lib-prediction-csv-export.scss',
})
export class LibPredictionCsvExport {
  @Input() results: BatchPredictionRow[] = [];
  @Input() projectId: number | null = null;

  downloadCsv(): void {
    if (!this.results.length) {
      return;
    }

    const csvContent = this._buildPredictionsCsv(this.results);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = downloadUrl;
    link.download = `predicciones-proyecto-${this.projectId ?? 'resultado'}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
  }

  private _buildPredictionsCsv(rows: BatchPredictionRow[]): string {
    const originalColumns: string[] = [];

    for (const row of rows) {
      for (const columnName of Object.keys(row.originalData ?? {})) {
        if (!originalColumns.includes(columnName)) {
          originalColumns.push(columnName);
        }
      }
    }

    const hasConfidence = rows.some((r) => r.confidence !== null);
    const hasBand = rows.some((r) => r.lower !== null && r.upper !== null);
    const headers = [
      'row_id',
      ...originalColumns,
      'prediction',
      ...(hasConfidence ? ['confidence', 'low_confidence'] : []),
      ...(hasBand ? ['lower_80', 'upper_80'] : []),
      'out_of_range',
    ];
    const csvRows = [headers.join(',')];

    for (const row of rows) {
      const values = [
        this._escapeCsvValue(row.rowId),
        ...originalColumns.map((columnName) =>
          this._escapeCsvValue(row.originalData?.[columnName]),
        ),
        this._escapeCsvValue(row.prediction),
        ...(hasConfidence
          ? [this._escapeCsvValue(row.confidence), this._escapeCsvValue(row.lowConfidence)]
          : []),
        ...(hasBand ? [this._escapeCsvValue(row.lower), this._escapeCsvValue(row.upper)] : []),
        this._escapeCsvValue(row.outOfRange.join('; ')),
      ];

      csvRows.push(values.join(','));
    }

    return csvRows.join('\n');
  }

  private _escapeCsvValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }

    const normalizedValue = typeof value === 'object' ? JSON.stringify(value) : String(value);

    return `"${normalizedValue.replace(/"/g, '""')}"`;
  }
}
