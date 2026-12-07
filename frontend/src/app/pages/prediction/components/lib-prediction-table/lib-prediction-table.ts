import { Component, EventEmitter, Input, Output } from '@angular/core';
import { BatchPredictionRow } from '../../../../core/interfaces/prediction.interface';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-prediction-table',
  standalone: true,
  imports: [MatIconModule, MatButtonModule],
  templateUrl: './lib-prediction-table.html',
  styleUrl: './lib-prediction-table.scss',
})
export class LibPredictionTable {
  @Input() results: BatchPredictionRow[] = [];
  @Input() showExplain = true;
  @Output() explainRow = new EventEmitter<number>();

  onExplainClick(rowId: number): void {
    this.explainRow.emit(rowId);
  }
}
