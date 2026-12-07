import {
  ChangeDetectorRef,
  Component,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { filter, switchMap } from 'rxjs';
import { ExperimentSummary } from '../../../core/interfaces/experiment.interface';
import { ExperimentsService } from '../../../core/services/experiments/experiments.service';
import { NotificationService } from '../../../core/services/notification.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import {
  describeConfig,
  formatDuration,
  metricLabel,
  STATUS_LABELS,
} from '../../../core/utils/training-config';
import { confirmAction } from '../lib-confirm-dialog/lib-confirm-dialog';

/** Every training run of a project: pick the one used to predict, or delete old ones. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-experiments-list',
  imports: [DatePipe, MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './lib-experiments-list.html',
  styleUrl: './lib-experiments-list.scss',
})
export class LibExperimentsList implements OnChanges {
  @Input({ required: true }) projectId!: number;
  /** Change it to reload the list (e.g. when a training finishes). */
  @Input() refreshKey: unknown = null;
  @Input() defaultTimeLimit: number | null = null;

  @Output() activeChanged = new EventEmitter<ExperimentSummary>();

  experiments: ExperimentSummary[] = [];
  isLoading = false;
  loadError: string | null = null;

  private _service = inject(ExperimentsService);
  private _dialog = inject(MatDialog);
  private _notifications = inject(NotificationService);
  private _cdr = inject(ChangeDetectorRef);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['projectId'] || changes['refreshKey']) {
      this.load();
    }
  }

  statusLabel(status: string): string {
    return STATUS_LABELS[status] ?? status;
  }

  configText(experiment: ExperimentSummary): string {
    return describeConfig(experiment.config, this.defaultTimeLimit);
  }

  metricText(experiment: ExperimentSummary): string {
    const metric = experiment.mainMetric;
    if (!metric) return '—';
    return `${metricLabel(metric.metric)}: ${metric.value.toFixed(3)}`;
  }

  duration(experiment: ExperimentSummary): string {
    return formatDuration(experiment.fitSeconds) || '—';
  }

  load(): void {
    if (!this.projectId) return;
    this.isLoading = true;
    this.loadError = null;
    this._service.list(this.projectId).subscribe({
      next: (experiments) => {
        this.experiments = experiments;
        this.isLoading = false;
        this._cdr.markForCheck();
      },
      error: (error) => {
        this.loadError = apiErrorMessage(error, 'No se pudieron cargar los experimentos.');
        this.isLoading = false;
        this._cdr.markForCheck();
      },
    });
  }

  activate(experiment: ExperimentSummary): void {
    this._service.activate(this.projectId, experiment.id).subscribe({
      next: (updated) => {
        this._notifications.showNotification(
          `Ahora predices con el experimento ${updated.id}.`,
          'Vale',
          3000,
        );
        this.activeChanged.emit(updated);
        this.load();
      },
      error: (error) => this._notify(error, 'No se pudo activar el experimento.'),
    });
  }

  remove(experiment: ExperimentSummary): void {
    confirmAction(this._dialog, {
      title: `¿Borrar el experimento ${experiment.id}?`,
      message:
        'Se borran su modelo, métricas y configuración. No se puede deshacer. ' +
        'Los demás experimentos del proyecto no cambian.',
      confirmLabel: 'Borrar',
      destructive: true,
    })
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => this._service.delete(this.projectId, experiment.id)),
      )
      .subscribe({
        next: () => this.load(),
        error: (error) => this._notify(error, 'No se pudo borrar el experimento.'),
      });
  }

  private _notify(error: unknown, fallback: string): void {
    this._notifications.showNotification(apiErrorMessage(error, fallback), 'Cerrar', 5000);
  }
}
