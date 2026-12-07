import { Component, Input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MetricsResponse } from '../../../../core/interfaces/prediction.interface';
import { LibMetrics } from '../lib-metrics/lib-metrics';
import { LibRocCurve } from '../../../../shared/components/charts/lib-roc-curve/lib-roc-curve';
import { LibConfusionMatrix } from '../../../../shared/components/charts/lib-confusion-matrix/lib-confusion-matrix';
import { LibScatterChart } from '../../../../shared/components/charts/lib-scatter-chart/lib-scatter-chart';
import { LibErrorHistogram } from '../../../../shared/components/charts/lib-error-histogram/lib-error-histogram';
import { LibFeatureImportance } from '../../../../shared/components/charts/lib-feature-importance/lib-feature-importance';
import { LibTimeSeriesChart } from '../../../../shared/components/charts/lib-time-series-chart/lib-time-series-chart';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-prediction-metrics',
  standalone: true,
  imports: [
    MatCardModule,
    LibMetrics,
    LibRocCurve,
    LibConfusionMatrix,
    LibScatterChart,
    LibErrorHistogram,
    LibFeatureImportance,
    LibTimeSeriesChart,
  ],
  templateUrl: './lib-prediction-metrics.html',
  styleUrl: './lib-prediction-metrics.scss',
})
export class LibPredictionMetrics {
  @Input() metricsData: MetricsResponse | null = null;
  @Input() featureImportanceData: Record<string, number> | null = null;
  @Input() selectedProblemType: string | undefined;
  @Input() isLoading = false;
  @Input() isExpertUser = false;

  get hasFeatureImportanceData(): boolean {
    return !!this.featureImportanceData && Object.keys(this.featureImportanceData).length > 0;
  }

  get isTimeSeriesProblem(): boolean {
    return this.selectedProblemType === 'time_series';
  }
}
