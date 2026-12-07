import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatOption } from '@angular/material/core';
import { PredictionModel } from '../../../../core/interfaces/prediction.interface';
import { LibFileUploader } from '../../../../shared/components/lib-file-uploader/lib-file-uploader';
import { LibPageCard } from '../../../../shared/components/lib-page-card/lib-page-card';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-prediction-setup-card',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    MatOption,
    LibFileUploader,
    LibPageCard,
  ],
  templateUrl: './lib-prediction-setup-card.html',
  styleUrl: './lib-prediction-setup-card.scss',
})
export class LibPredictionSetupCard {
  @Input() formGroup!: FormGroup;
  @Input() availableModels: PredictionModel[] = [];
  @Input() selectedFile: File | null = null;
  @Input() isPredicting = false;
  @Input() openmlTaskId: number | null = null;

  @Output() fileSelected = new EventEmitter<File>();
  @Output() downloadOpenmlTest = new EventEmitter<void>();
}
