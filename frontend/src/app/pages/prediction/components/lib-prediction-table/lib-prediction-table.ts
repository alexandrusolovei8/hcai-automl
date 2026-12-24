import { LibTerm } from '../../../../shared/components/lib-term/lib-term';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { BatchPredictionRow } from '../../../../core/interfaces/prediction.interface';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

/** Rows drawn at a time: thousands of them would freeze the page. */
export const TABLE_PAGE = 100;

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-prediction-table',
  standalone: true,
  imports: [MatIconModule, MatButtonModule, MatProgressSpinnerModule, LibTerm],
  templateUrl: './lib-prediction-table.html',
  styleUrl: './lib-prediction-table.scss',
})
export class LibPredictionTable {
  @Input() set results(value: BatchPredictionRow[]) {
    this._results = value;
    this.shown = TABLE_PAGE;
  }
  get results(): BatchPredictionRow[] {
    return this._results;
  }
  private _results: BatchPredictionRow[] = [];
  @Input() showExplain = true;
  /** Row whose explanation is on its way. */
  @Input() explainingRowId: number | null = null;
  @Output() explainRow = new EventEmitter<number>();

  shown = TABLE_PAGE;

  get visibleRows(): BatchPredictionRow[] {
    return this._results.slice(0, this.shown);
  }

  get remaining(): number {
    return Math.max(0, this._results.length - this.shown);
  }

  showMore(): void {
    this.shown += TABLE_PAGE;
  }

  get hasConfidence(): boolean {
    return this.results.some((r) => r.confidence !== null);
  }

  get hasBand(): boolean {
    return this.results.some((r) => r.lower !== null && r.upper !== null);
  }

  get columnCount(): number {
    return 2 + (this.hasConfidence || this.hasBand ? 1 : 0) + (this.showExplain ? 1 : 0);
  }

  percent(value: number): string {
    return `${(value * 100).toLocaleString('es-ES', { maximumFractionDigits: 0 })} %`;
  }

  number(value: number): string {
    return value.toLocaleString('es-ES', { maximumFractionDigits: 2 });
  }

  onExplainClick(rowId: number): void {
    this.explainRow.emit(rowId);
  }
}
