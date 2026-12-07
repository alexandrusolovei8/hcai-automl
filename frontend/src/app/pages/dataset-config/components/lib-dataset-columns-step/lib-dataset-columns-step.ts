import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { ColumnDefinition } from '../../../../core/interfaces/column-def.interface';
import { LibInfoCard } from '../../../../shared/components/lib-info-card/lib-info-card';
import { LibTable } from '../../../../shared/components/lib-table/lib-table';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-dataset-columns-step',
  imports: [LibTable, LibInfoCard, MatExpansionModule],
  templateUrl: './lib-dataset-columns-step.html',
  styleUrl: './lib-dataset-columns-step.scss',
})
export class LibDatasetColumnsStep {
  @Input() detectedColumns: ColumnDefinition[] = [];
  @Input() displayedColumns: string[] = [];
  @Input() isOpenML = false;
  /** Free-text description written by the dataset's uploader on OpenML. */
  @Input() datasetDescription: string | null = null;
  /** Columns whose description was filled in from OpenML when the task was loaded. */
  @Input() describedColumns = 0;

  @Output() targetChanged = new EventEmitter<ColumnDefinition>();
  @Output() timeColumnChanged = new EventEmitter<ColumnDefinition | null>();
  @Output() idColumnChanged = new EventEmitter<ColumnDefinition[] | null>();

  get openMLHintTitle(): string {
    const total = this.detectedColumns.length;
    if (this.describedColumns === 0) {
      return 'OpenML no describe las columnas de este dataset';
    }
    if (this.describedColumns >= total) {
      return 'Hemos rellenado todas las descripciones con datos de OpenML';
    }
    return `Hemos rellenado ${this.describedColumns} de ${total} descripciones con datos de OpenML`;
  }

  get openMLHintMessage(): string {
    const help = this.datasetDescription
      ? ' Puede apoyarse en la descripción general del dataset que aparece debajo.'
      : '';
    if (this.describedColumns === 0) {
      return `Escriba usted lo que significa cada columna.${help}`;
    }
    return (
      'Revíselas antes de continuar: las escribe el autor del dataset en texto libre y pueden ' +
      `estar incompletas o ser poco claras.${help}`
    );
  }
}
