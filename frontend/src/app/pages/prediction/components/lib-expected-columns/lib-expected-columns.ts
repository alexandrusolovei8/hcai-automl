/* eslint-disable @angular-eslint/component-selector */
import { Component, Input } from '@angular/core';
import { DataColumnDefinition } from '../../../../core/interfaces/column-def.interface';
import { MatIconModule } from '@angular/material/icon';
import { LibPageCard } from '../../../../shared/components/lib-page-card/lib-page-card';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'lib-expected-columns',
  imports: [MatIconModule, LibPageCard, MatButtonModule],
  templateUrl: './lib-expected-columns.html',
  styleUrl: './lib-expected-columns.scss',
})
export class LibExpectedColumns {
  @Input() dictionaryData: DataColumnDefinition[] = [];

  isExpanded = false;

  toggleDictionary() {
    this.isExpanded = !this.isExpanded;
  }
}
