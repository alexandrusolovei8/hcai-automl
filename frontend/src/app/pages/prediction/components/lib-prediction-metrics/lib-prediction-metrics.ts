import { Component, Input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import { MetricsResponse } from '../../../../core/interfaces/prediction.interface';
import { LibMetrics } from '../lib-metrics/lib-metrics';
import { LibRocCurve } from '../../../../shared/components/charts/lib-roc-curve/lib-roc-curve';
import { LibConfusionMatrix } from '../../../../shared/components/charts/lib-confusion-matrix/lib-confusion-matrix';
import { LibScatterChart } from '../../../../shared/components/charts/lib-scatter-chart/lib-scatter-chart';
import { LibErrorHistogram } from '../../../../shared/components/charts/lib-error-histogram/lib-error-histogram';
import { LibFeatureImportance } from '../../../../shared/components/charts/lib-feature-importance/lib-feature-importance';
import { LibTimeSeriesChart } from '../../../../shared/components/charts/lib-time-series-chart/lib-time-series-chart';
import { describeEvaluationSet } from '../../../../core/utils/evaluation-set';
import { LibSourceBadge } from '../../../../shared/components/lib-source-badge/lib-source-badge';
import { resultsSummarySentence } from '../../../../core/utils/results-summary';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-prediction-metrics',
  standalone: true,
  imports: [
    MatCardModule,
    MatTabsModule,
    LibMetrics,
    LibRocCurve,
    LibConfusionMatrix,
    LibScatterChart,
    LibErrorHistogram,
    LibFeatureImportance,
    LibTimeSeriesChart,
    LibSourceBadge,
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

  get evaluationDescription(): string | null {
    return describeEvaluationSet(this.metricsData?.evaluation);
  }

  get isTimeSeriesProblem(): boolean {
    return this.selectedProblemType === 'time_series';
  }

  /** Plain-language sentence shown above the numbers. */
  get summarySentence(): string | null {
    return resultsSummarySentence(this.selectedProblemType, this.metricsData);
  }

  get hasConfusionMatrix(): boolean {
    const kind = this.selectedProblemType;
    return (
      (kind === 'binary' || kind === 'multiclass') &&
      !!this.metricsData?.confusionMatrix &&
      !!this.metricsData?.classNames
    );
  }

  /** True when at least one chart tab has data to show. */
  get hasCharts(): boolean {
    const m = this.metricsData;
    if (!m) return false;
    switch (this.selectedProblemType) {
      case 'binary':
        return !!m.rocCurve || this.hasConfusionMatrix || this.hasFeatureImportanceData;
      case 'multiclass':
        return this.hasConfusionMatrix || this.hasFeatureImportanceData;
      case 'regression':
        return !!m.scatterData || !!m.errorHistogram || this.hasFeatureImportanceData;
      case 'time_series':
        return !!m.timeSeriesData;
      default:
        return false;
    }
  }
}
