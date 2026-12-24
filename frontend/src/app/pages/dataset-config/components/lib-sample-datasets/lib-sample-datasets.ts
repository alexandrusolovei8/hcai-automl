import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { SampleDataset } from '../../../../core/interfaces/sample-dataset.interface';

/** "Probar con un ejemplo": bundled datasets that fill in the whole form. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-sample-datasets',
  imports: [MatIconModule, MatProgressSpinnerModule],
  templateUrl: './lib-sample-datasets.html',
  styleUrl: './lib-sample-datasets.scss',
})
export class LibSampleDatasets {
  @Input() samples: SampleDataset[] = [];
  /** Key of the example being loaded; the others wait. */
  @Input() loadingKey: string | null = null;

  @Output() chosen = new EventEmitter<string>();
}
