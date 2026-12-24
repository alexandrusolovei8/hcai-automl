import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { catchError, filter, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { ExperimentSummary, ProjectOverview } from '../../core/interfaces/experiment.interface';
import { ExperimentsService } from '../../core/services/experiments/experiments.service';
import { NotificationService } from '../../core/services/notification.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { metricLabel, STATUS_LABELS } from '../../core/utils/training-config';
import { confirmAction } from '../../shared/components/lib-confirm-dialog/lib-confirm-dialog';
import { LibPageHeader } from '../../shared/components/lib-page-header/lib-page-header';
import { LibApiTokens } from '../../shared/components/lib-api-tokens/lib-api-tokens';

/** How many projects the home page lists (newest first). */
export const DASHBOARD_PROJECTS = 6;

const PROBLEM_LABELS: Record<string, string> = {
  binary: 'Clasificación binaria',
  multiclass: 'Clasificación multiclase',
  classification: 'Clasificación',
  regression: 'Regresión',
  time_series: 'Serie temporal',
};

const STATUS_ICONS: Record<string, string> = {
  pending: 'schedule',
  training: 'autorenew',
  ready: 'check_circle',
  failed: 'error',
  cancelled: 'block',
};

export interface DashboardRow {
  project: ProjectOverview;
  latest: ExperimentSummary | null;
}

/** Most recent run of a project, or null when it has none. */
export function latestExperiment(experiments: ExperimentSummary[]): ExperimentSummary | null {
  return experiments.reduce<ExperimentSummary | null>(
    (latest, e) => (!latest || e.createdAt > latest.createdAt ? e : latest),
    null,
  );
}

export function metricText(experiment: ExperimentSummary | null): string {
  const metric = experiment?.mainMetric;
  if (!metric) return 'Sin métrica todavía';
  const value = metric.value.toLocaleString('es-ES', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
  return `${metricLabel(metric.metric)}: ${value}`;
}

/** "Inicio": the user's latest projects with the state of their last training. */
@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, LibApiTokens, LibPageHeader, MatButtonModule, MatIconModule, RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  private readonly _experiments = inject(ExperimentsService);
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _dialog = inject(MatDialog);
  private readonly _notifications = inject(NotificationService);

  readonly rows = signal<DashboardRow[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly deletingId = signal<number | null>(null);
  readonly metricText = metricText;

  ngOnInit(): void {
    this._load();
  }

  deleteProject(project: ProjectOverview): void {
    confirmAction(this._dialog, {
      title: `¿Borrar «${project.name}»?`,
      message:
        'Se borrarán el proyecto, sus experimentos, sus modelos y los archivos que subiste. No se puede deshacer.',
      confirmLabel: 'Borrar proyecto',
      destructive: true,
    })
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.deletingId.set(project.id);
          return this._experiments.deleteProject(project.id);
        }),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe({
        next: () => {
          this.deletingId.set(null);
          if (localStorage.getItem('selectedProjectId') === String(project.id)) {
            localStorage.removeItem('selectedProjectId');
          }
          this._notifications.showNotification(`«${project.name}» borrado.`, 'Cerrar', 3000);
          // Load again: an older project may take the free place.
          this._load();
        },
        error: (error) => {
          this.deletingId.set(null);
          this._notifications.showNotification(
            apiErrorMessage(error, 'No se pudo borrar el proyecto.'),
            'Cerrar',
            5000,
          );
        },
      });
  }

  /** "Predecir" opens the prediction page with this project. */
  rememberProject(projectId: number): void {
    localStorage.setItem('selectedProjectId', String(projectId));
  }

  private _load(): void {
    this._experiments
      .listProjects()
      .pipe(
        map((projects) => [...projects].sort((a, b) => b.id - a.id).slice(0, DASHBOARD_PROJECTS)),
        switchMap((projects) =>
          projects.length ? forkJoin(projects.map((p) => this._row(p))) : of([]),
        ),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe({
        next: (rows) => {
          this.rows.set(rows);
          this.isLoading.set(false);
        },
        error: (error) => {
          this.loadError.set(apiErrorMessage(error, 'No se pudieron cargar tus proyectos.'));
          this.isLoading.set(false);
        },
      });
  }

  problemLabel(kind: string | null): string {
    return kind ? (PROBLEM_LABELS[kind] ?? kind) : 'Tipo sin definir';
  }

  statusLabel(status: string): string {
    return STATUS_LABELS[status] ?? status;
  }

  statusIcon(status: string): string {
    return STATUS_ICONS[status] ?? 'help_outline';
  }

  private _row(project: ProjectOverview): Observable<DashboardRow> {
    return this._experiments.list(project.id).pipe(
      map((experiments) => ({ project, latest: latestExperiment(experiments) })),
      // One project failing to load should not hide the others.
      catchError(() => of({ project, latest: null })),
    );
  }
}
