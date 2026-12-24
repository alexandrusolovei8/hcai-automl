import { Component } from '@angular/core';
import { MatTableModule } from '@angular/material/table';
import { MatInputModule } from '@angular/material/input';
import { FormsModule } from '@angular/forms';
import { MatRadioModule } from '@angular/material/radio';
import { LibTableDirective } from './lib-table.directive';
import { ColumnDefinition } from '../../../core/interfaces/column-def.interface';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-table',
  imports: [
    MatTableModule,
    MatInputModule,
    FormsModule,
    MatRadioModule,
    MatIconModule,
    MatTooltipModule,
    MatButtonModule,
    MatCheckboxModule,
  ],
  templateUrl: './lib-table.html',
  styleUrl: './lib-table.scss',
})
export class LibTable extends LibTableDirective {
  // The roles live in the columns themselves: they may come already marked
  // (OpenML's label, a bundled example, going back a step).

  setTarget(element: ColumnDefinition) {
    for (const column of this.columns) column.isTarget = column === element;
    this.targetChanged.emit(element);
  }

  setTimeColumn(element: ColumnDefinition) {
    for (const column of this.columns) column.isTimeColumn = column === element;
    this.timeColumnChanged.emit(element);
  }

  setIdColumn(element: ColumnDefinition, checked: boolean) {
    element.isIdColumn = checked;
    const selected = this.columns.filter((column) => column.isIdColumn);
    this.idColumnChanged.emit(selected.length ? selected : null);
  }
}
