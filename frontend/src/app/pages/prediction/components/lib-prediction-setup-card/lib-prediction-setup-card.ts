import { Component, Input } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatOption } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { PredictionModel } from '../../../../core/interfaces/prediction.interface';
import { LibPageCard } from '../../../../shared/components/lib-page-card/lib-page-card';

/** Which trained model answers the predictions. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-prediction-setup-card',
  standalone: true,
  imports: [ReactiveFormsModule, MatFormFieldModule, MatSelectModule, MatOption, LibPageCard],
  templateUrl: './lib-prediction-setup-card.html',
  styleUrl: './lib-prediction-setup-card.scss',
})
export class LibPredictionSetupCard {
  @Input() formGroup!: FormGroup;
  @Input() availableModels: PredictionModel[] = [];
}
