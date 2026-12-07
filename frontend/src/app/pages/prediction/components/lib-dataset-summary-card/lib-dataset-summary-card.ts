import { Component, Input } from '@angular/core';
import { LibPageCard } from '../../../../shared/components/lib-page-card/lib-page-card';
import { MatIconModule } from '@angular/material/icon';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-dataset-summary-card',
  standalone: true,
  imports: [LibPageCard, MatIconModule],
  templateUrl: './lib-dataset-summary-card.html',
  styleUrl: './lib-dataset-summary-card.scss',
})
export class LibDatasetSummaryCard {
  @Input() datasetDescription: string | null = null;
  @Input() datasetAttributes: { name: string; description: string }[] = [];
  @Input() taskId: number | null = null;
}
