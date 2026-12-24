import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { DataColumnDefinition } from '../../../../core/interfaces/column-def.interface';
import { LibFileUploader } from '../../../../shared/components/lib-file-uploader/lib-file-uploader';
import { LibExpectedColumns } from '../lib-expected-columns/lib-expected-columns';

/** Predict every row of a file. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-batch-form',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    LibExpectedColumns,
    LibFileUploader,
  ],
  templateUrl: './lib-batch-form.html',
  styleUrl: './lib-batch-form.scss',
})
export class LibBatchForm {
  @Input() dictionaryData: DataColumnDefinition[] = [];
  @Input() selectedFile: File | null = null;
  @Input() isPredicting = false;
  @Input() isDownloadingTest = false;
  @Input() openmlTaskId: number | null = null;
  @Input() errorMessage: string | null = null;

  @Output() fileSelected = new EventEmitter<File>();
  @Output() downloadOpenmlTest = new EventEmitter<void>();
  @Output() predict = new EventEmitter<void>();
}
