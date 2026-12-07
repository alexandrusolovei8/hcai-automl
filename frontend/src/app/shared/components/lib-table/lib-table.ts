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
  selectedTarget: ColumnDefinition | null = null;
  selectedTimeColumn: ColumnDefinition | null = null;
  selectedIdColumns: ColumnDefinition[] = [];

  setTarget(element: ColumnDefinition) {
    if (this.selectedTarget) this.selectedTarget.isTarget = false;

    element.isTarget = true;
    this.selectedTarget = element;
    this.targetChanged.emit(element);
  }

  setTimeColumn(element: ColumnDefinition) {
    if (this.selectedTimeColumn) this.selectedTimeColumn.isTimeColumn = false;
    element.isTimeColumn = true;
    this.selectedTimeColumn = element;
    this.timeColumnChanged.emit(element);
  }

  setIdColumn(element: ColumnDefinition, checked: boolean) {
    if (checked) {
      element.isIdColumn = true;
      // add if not present
      if (!this.selectedIdColumns.find((c) => c.columnName === element.columnName)) {
        this.selectedIdColumns.push(element);
      }
    } else {
      element.isIdColumn = false;
      this.selectedIdColumns = this.selectedIdColumns.filter(
        (c) => c.columnName !== element.columnName,
      );
    }
    this.idColumnChanged.emit(this.selectedIdColumns.length ? this.selectedIdColumns : null);
  }
}
