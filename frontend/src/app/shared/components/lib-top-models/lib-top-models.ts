import { DecimalPipe } from '@angular/common';
import { Component, Input } from '@angular/core';
import { LeaderboardRow } from '../../../core/interfaces/experiment.interface';
import { isErrorMetric, RankedModel, rankModels } from '../../../core/utils/model-insights';
import { formatDuration, metricLabel } from '../../../core/utils/training-config';
import { LibSourceBadge } from '../lib-source-badge/lib-source-badge';

/** The models AutoGluon tried in one run: top 3 with bars, or the full table for experts. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-top-models',
  imports: [DecimalPipe, LibSourceBadge],
  templateUrl: './lib-top-models.html',
  styleUrl: './lib-top-models.scss',
})
export class LibTopModels {
  @Input() leaderboard: LeaderboardRow[] = [];
  @Input() chosenModel: string | null = null;
  @Input() isExpertUser = false;

  readonly formatDuration = formatDuration;

  get metric(): string | null {
    return this.leaderboard.find((row) => row.evalMetric)?.evalMetric ?? null;
  }

  get metricText(): string {
    const label = metricLabel(this.metric);
    return isErrorMetric(this.metric) ? `${label} (menor es mejor)` : `${label} (mayor es mejor)`;
  }

  get topModels(): RankedModel[] {
    return rankModels(this.leaderboard, this.chosenModel, 3);
  }

  get allModels(): RankedModel[] {
    return rankModels(this.leaderboard, this.chosenModel);
  }
}
