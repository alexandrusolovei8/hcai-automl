import { DatePipe } from '@angular/common';
import { Component, Input } from '@angular/core';
import { ExperimentDetail } from '../../../core/interfaces/experiment.interface';
import { describeEvaluationSet } from '../../../core/utils/evaluation-set';
import { dataSourceKind, modelFamilyName } from '../../../core/utils/model-insights';
import { describeConfig, formatDuration, metricLabel } from '../../../core/utils/training-config';
import { LibSourceBadge } from '../lib-source-badge/lib-source-badge';
import { LibTopModels } from '../lib-top-models/lib-top-models';

/** Model card: what was trained, when, how well (and on which data). Same for every level. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-model-card',
  imports: [DatePipe, LibSourceBadge, LibTopModels],
  templateUrl: './lib-model-card.html',
  styleUrl: './lib-model-card.scss',
})
export class LibModelCard {
  @Input({ required: true }) experiment!: ExperimentDetail;
  @Input() projectName: string | null = null;
  @Input() openmlTaskId: number | null = null;
  @Input() isExpertUser = false;
  @Input() showTopModels = true;

  get dataSource() {
    return dataSourceKind(this.openmlTaskId);
  }

  get algorithm(): string {
    return modelFamilyName(this.experiment.bestModel);
  }

  get trainingTime(): string {
    return formatDuration(this.experiment.fitSeconds) || '—';
  }

  get metricText(): string {
    const metric = this.experiment.mainMetric;
    if (!metric) return '—';
    return `${metricLabel(metric.metric)}: ${metric.value.toLocaleString('es-ES', { maximumFractionDigits: 3 })}`;
  }

  get evaluationText(): string | null {
    return describeEvaluationSet(this.experiment.metrics?.evaluation);
  }

  get predictionTime(): string | null {
    const seconds = this.experiment.predictionSeconds;
    const rows = this.experiment.metrics?.evaluation?.rows;
    if (seconds === null || !rows) return null;
    const perThousand = (seconds / rows) * 1000;
    return `${perThousand.toLocaleString('es-ES', { maximumFractionDigits: 2 })} s por cada 1.000 filas`;
  }

  get configText(): string {
    return describeConfig(this.experiment.config, null);
  }
}
