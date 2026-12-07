import { Directive } from '@angular/core';
import { FormGroup, FormControl, Validators } from '@angular/forms';

@Directive()
export class PredictionDirective {
  form = new FormGroup({
    selectedProjectId: new FormControl<number | null>(null, Validators.required),
  });
}
