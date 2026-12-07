import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ColumnDefinition } from '../../../../core/interfaces/column-def.interface';
import { LibTable } from '../../../../shared/components/lib-table/lib-table';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-dataset-columns-step',
  imports: [LibTable],
  templateUrl: './lib-dataset-columns-step.html',
  styleUrl: './lib-dataset-columns-step.scss',
})
export class LibDatasetColumnsStep {
  @Input() detectedColumns: ColumnDefinition[] = [];
  @Input() displayedColumns: string[] = [];
  @Input() isOpenML = false;

  @Output() targetChanged = new EventEmitter<ColumnDefinition>();
  @Output() timeColumnChanged = new EventEmitter<ColumnDefinition | null>();
  @Output() idColumnChanged = new EventEmitter<ColumnDefinition[] | null>();
}
