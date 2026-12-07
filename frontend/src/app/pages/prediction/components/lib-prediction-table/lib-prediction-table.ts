import { LibTerm } from '../../../../shared/components/lib-term/lib-term';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { BatchPredictionRow } from '../../../../core/interfaces/prediction.interface';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-prediction-table',
  standalone: true,
  imports: [MatIconModule, MatButtonModule, LibTerm],
  templateUrl: './lib-prediction-table.html',
  styleUrl: './lib-prediction-table.scss',
})
export class LibPredictionTable {
  @Input() results: BatchPredictionRow[] = [];
  @Input() showExplain = true;
  @Output() explainRow = new EventEmitter<number>();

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
