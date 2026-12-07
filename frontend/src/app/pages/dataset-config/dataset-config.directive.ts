import { Directive } from '@angular/core';

@Directive()
export class DatasetConfigDirective {
  displayedColumns: string[] = ['name', 'description', 'target'];
}
