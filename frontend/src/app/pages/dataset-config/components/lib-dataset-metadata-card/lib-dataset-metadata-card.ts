import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatOption } from '@angular/material/core';
import { LibPageCard } from '../../../../shared/components/lib-page-card/lib-page-card';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-dataset-metadata-card',
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatOption,
    LibPageCard,
  ],
  templateUrl: './lib-dataset-metadata-card.html',
  styleUrl: './lib-dataset-metadata-card.scss',
})
export class LibDatasetMetadataCard {
  @Input() datasetName = '';
  @Input() datasetScope = '';
  @Input() datasetCriticality = '';

  @Output() datasetNameChange = new EventEmitter<string>();
  @Output() datasetScopeChange = new EventEmitter<string>();
  @Output() datasetCriticalityChange = new EventEmitter<string>();
}
