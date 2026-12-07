import { EventEmitter, Directive, Input, Output } from '@angular/core';
import { ColumnDefinition } from '../../../core/interfaces/column-def.interface';

@Directive()
export class LibTableDirective {
  @Input() displayedColumns: string[] = [];
  @Input() columns: ColumnDefinition[] = [];
  @Output() targetChanged: EventEmitter<ColumnDefinition> = new EventEmitter<ColumnDefinition>();
  @Output() timeColumnChanged = new EventEmitter<ColumnDefinition | null>();
  @Output() idColumnChanged = new EventEmitter<ColumnDefinition[] | null>();
}
