import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { ShapData } from '../../../../core/interfaces/prediction.interface';
import { formatValue, shapSentence } from '../../../../core/utils/shap-text';
import { LibShapChart } from '../../../../shared/components/charts/lib-shap-chart/lib-shap-chart';
import { LibSourceBadge } from '../../../../shared/components/lib-source-badge/lib-source-badge';

/** Why the model answered what it answered for one row. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-shap-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, LibShapChart, LibSourceBadge],
  templateUrl: './lib-shap-dialog.html',
  styleUrl: './lib-shap-dialog.scss',
})
export class LibShapDialog {
  readonly data = inject<ShapData>(MAT_DIALOG_DATA);
  readonly sentence = shapSentence(this.data);
  readonly finalPrediction = this.data.explanations.reduce(
    (sum, e) => sum + e.contribution,
    this.data.baseValue,
  );
  readonly formatValue = formatValue;
}
