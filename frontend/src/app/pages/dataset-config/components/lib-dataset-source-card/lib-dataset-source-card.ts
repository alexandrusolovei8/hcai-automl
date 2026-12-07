import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MatIconModule } from '@angular/material/icon';
import { LibFileUploader } from '../../../../shared/components/lib-file-uploader/lib-file-uploader';
import { LibPageCard } from '../../../../shared/components/lib-page-card/lib-page-card';

import { DatasetSourceType } from '../../../../core/interfaces/dataset-config.interface';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-dataset-source-card',
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
    MatIconModule,
    LibFileUploader,
    LibPageCard,
  ],
  templateUrl: './lib-dataset-source-card.html',
  styleUrl: './lib-dataset-source-card.scss',
})
export class LibDatasetSourceCard {
  @Input() datasetSource: DatasetSourceType = 'file';
  @Input() isOpenML = false;
  @Input() userFile: File | null = null;
  @Input() testFile: File | null = null;
  @Input() openmlTaskId = '';
  @Input() problemType = 'classification';
  @Input() showHelp = false;

  @Output() datasetSourceChange = new EventEmitter<DatasetSourceType>();
  @Output() fileSelected = new EventEmitter<File>();
  @Output() testFileSelected = new EventEmitter<File>();
  @Output() openmlTaskIdChange = new EventEmitter<string>();
  @Output() problemTypeChange = new EventEmitter<string>();
}
