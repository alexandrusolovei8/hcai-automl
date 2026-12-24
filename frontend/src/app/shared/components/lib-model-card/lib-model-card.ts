import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, Input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { ExperimentDetail } from '../../../core/interfaces/experiment.interface';
import { GroupReport } from '../../../core/interfaces/fairness.interface';
import { ExperimentsService } from '../../../core/services/experiments/experiments.service';
import { downloadBlob } from '../../../core/utils/download';
import { describeEvaluationSet } from '../../../core/utils/evaluation-set';
import { modelCardFilename, modelCardMarkdown } from '../../../core/utils/model-card-markdown';
import { dataSourceKind, modelFamilyName } from '../../../core/utils/model-insights';
import { describeConfig, formatDuration, metricLabel } from '../../../core/utils/training-config';
import { LibSourceBadge } from '../lib-source-badge/lib-source-badge';
import { LibTopModels } from '../lib-top-models/lib-top-models';

/** Sensitive columns included in the exported card. */
const MAX_FAIRNESS_COLUMNS = 3;

/** Model card: what was trained, when, how well (and on which data). Same for every level. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-model-card',
  imports: [DatePipe, MatButtonModule, MatIconModule, LibSourceBadge, LibTopModels],
  templateUrl: './lib-model-card.html',
  styleUrl: './lib-model-card.scss',
})
export class LibModelCard {
  @Input({ required: true }) experiment!: ExperimentDetail;
  @Input() projectName: string | null = null;
  @Input() openmlTaskId: number | null = null;
  @Input() isExpertUser = false;
  @Input() showTopModels = true;

  private readonly _experiments = inject(ExperimentsService);
  private readonly _destroyRef = inject(DestroyRef);
  readonly isExporting = signal(false);

  exportMarkdown(): void {
    const { experiment, projectName, openmlTaskId } = this;
    this.isExporting.set(true);
    this._fairnessReports()
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((fairness) => {
        this.isExporting.set(false);
        const text = modelCardMarkdown({
          experiment,
          projectName,
          openmlTaskId,
          fairness,
          exportedAt: new Date(),
        });
        downloadBlob(
          new Blob([text], { type: 'text/markdown;charset=utf-8' }),
          modelCardFilename(projectName, experiment.id),
        );
      });
  }

  /** Group analysis of the columns that look sensitive; null when it fails. */
  private _fairnessReports(): Observable<GroupReport[] | null> {
    const { projectId, id, problemType } = this.experiment;
    if (problemType === 'time_series') return of([]);
    return this._experiments.groups(projectId, id).pipe(
      switchMap(({ suggested }) =>
        suggested.length
          ? forkJoin(
              suggested
                .slice(0, MAX_FAIRNESS_COLUMNS)
                .map((column) => this._experiments.groups(projectId, id, column)),
            )
          : of([]),
      ),
      map((all) => all.map((a) => a.report).filter((r): r is GroupReport => r !== null)),
      catchError(() => of(null)),
    );
  }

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
