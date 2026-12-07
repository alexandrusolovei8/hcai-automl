import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { DataColumnDefinition } from '../../../../core/interfaces/column-def.interface';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-data-dictionary',
  standalone: true,
  imports: [MatIconModule, MatTableModule],
  templateUrl: './lib-data-dictionary.html',
  styleUrl: './lib-data-dictionary.scss',
})
export class LibDataDictionary {
  @Input() dictionaryData: DataColumnDefinition[] = [];

  displayedColumns: string[] = ['columnName', 'description'];
  isExpanded = false;

  toggleDictionary(): void {
    this.isExpanded = !this.isExpanded;
  }
}
