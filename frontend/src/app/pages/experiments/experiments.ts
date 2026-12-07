import { LibTerm } from '../../shared/components/lib-term/lib-term';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import {
  ExperimentDetail,
  ExperimentSummary,
  ProjectOverview,
} from '../../core/interfaces/experiment.interface';
import { AuthService } from '../../core/services/auth/auth.service';
import { ExperimentsService } from '../../core/services/experiments/experiments.service';
import { describeEvaluationSet } from '../../core/utils/evaluation-set';
import {
  comparabilityWarning,
  ComparableExperiment,
  comparisonMetricRows,
  comparisonSentence,
  dataSourceKind,
  featureImportanceDiff,
  ImportanceRow,
  MetricRow,
  modelFamilyName,
} from '../../core/utils/model-insights';
import { describeConfig, formatDuration, metricLabel } from '../../core/utils/training-config';
import { LibConfusionMatrix } from '../../shared/components/charts/lib-confusion-matrix/lib-confusion-matrix';
import {
  LibRocCompare,
  RocSeries,
} from '../../shared/components/charts/lib-roc-compare/lib-roc-compare';
import { seriesColors } from '../../core/theme/theme-colors';
import { LibPageHeader } from '../../shared/components/lib-page-header/lib-page-header';
import { LibSourceBadge } from '../../shared/components/lib-source-badge/lib-source-badge';
import { GroupReport } from '../../core/interfaces/fairness.interface';
import { GAP_LABELS, gapLevel, pct } from '../../core/utils/fairness';

export const MAX_COMPARED = 3;

/** "Mis experimentos": pick 2–3 finished runs of a project and compare them. */
@Component({
  selector: 'app-experiments',
  imports: [
    DatePipe,
    LibTerm,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    RouterLink,
    LibConfusionMatrix,
    LibPageHeader,
    LibRocCompare,
    LibSourceBadge,
  ],
  templateUrl: './experiments.html',
  styleUrl: './experiments.scss',
})
export class Experiments implements OnInit {
  private readonly _experimentsService = inject(ExperimentsService);
  private readonly _authService = inject(AuthService);
  private readonly _cdr = inject(ChangeDetectorRef);
  private readonly _destroyRef = inject(DestroyRef);

  readonly maxCompared = MAX_COMPARED;

  projects: ProjectOverview[] = [];
  selectedProjectId: number | null = null;
  experiments: ExperimentSummary[] = [];
  selectedIds: number[] = [];
  compared: ExperimentDetail[] = [];

  isLoadingProjects = true;
  isLoadingExperiments = false;
  isLoadingComparison = false;
  loadError: string | null = null;

  sentence: string | null = null;
  warning: string | null = null;
  metricRows: MetricRow[] = [];
  importanceRows: ImportanceRow[] = [];
  rocSeries: RocSeries[] = [];

  /** Group columns every compared run can be split by, and the chosen one's reports. */
  groupColumns: string[] = [];
  groupColumn: string | null = null;
  groupReports: (GroupReport | null)[] = [];
  readonly gapLabels = GAP_LABELS;

  private readonly _detailCache = new Map<number, ExperimentDetail>();

  get isExpertUser(): boolean {
    return this._authService.getUserExpLevel() === 'Alto';
  }

  get selectedProject(): ProjectOverview | null {
    return this.projects.find((p) => p.id === this.selectedProjectId) ?? null;
  }

  get dataSource() {
    return dataSourceKind(this.selectedProject?.openmlTaskId);
  }

  get hasRoc(): boolean {
    return this.rocSeries.length >= 2;
  }

  get hasConfusion(): boolean {
    return this.compared.some((e) => (e.metrics?.confusionMatrix?.length ?? 0) > 0);
  }

  ngOnInit(): void {
    this._experimentsService
      .listProjects()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe((projects) => {
        this.isLoadingProjects = false;
        if (projects === null) {
          this.loadError = 'No se pudieron cargar tus proyectos. Inténtalo de nuevo más tarde.';
        } else {
          this.projects = projects.filter((p) => p.experiments > 0);
          const first =
            this.projects.find((p) => p.readyExperiments >= 2) ??
            this.projects.find((p) => p.readyExperiments >= 1) ??
            this.projects[0];
          if (first) this.selectProject(first.id);
        }
        this._cdr.markForCheck();
      });
  }

  selectProject(projectId: number): void {
    this.selectedProjectId = projectId;
    this.experiments = [];
    this.selectedIds = [];
    this._detailCache.clear();
    this._setCompared([]);
    this.isLoadingExperiments = true;
    this._experimentsService
      .list(projectId)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe((experiments) => {
        this.isLoadingExperiments = false;
        if (experiments === null) {
          this.loadError = 'No se pudieron cargar los experimentos de este proyecto.';
        } else {
          this.loadError = null;
          this.experiments = experiments.filter((e) => e.status === 'ready');
          // Start with the two most recent runs so the page shows a comparison right away.
          const preselected = [...this.experiments]
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .slice(0, 2)
            .map((e) => e.id);
          if (preselected.length === 2) this._updateSelection(preselected);
        }
        this._cdr.markForCheck();
      });
  }

  isSelected(id: number): boolean {
    return this.selectedIds.includes(id);
  }

  canToggle(id: number): boolean {
    return this.isSelected(id) || this.selectedIds.length < MAX_COMPARED;
  }

  toggle(id: number): void {
    if (!this.canToggle(id)) return;
    const next = this.isSelected(id)
      ? this.selectedIds.filter((x) => x !== id)
      : [...this.selectedIds, id];
    this._updateSelection(next);
  }

  label(experiment: ExperimentSummary): string {
    return `Experimento ${experiment.id}`;
  }

  colorOf(index: number): string {
    const colors = seriesColors();
    return colors[index % colors.length];
  }

  metricText(experiment: ExperimentSummary): string {
    const metric = experiment.mainMetric;
    if (!metric) return '—';
    return `${metricLabel(metric.metric)} ${metric.value.toLocaleString('es-ES', { maximumFractionDigits: 3 })}`;
  }

  algorithm(experiment: ExperimentSummary): string {
    return modelFamilyName(experiment.bestModel);
  }

  duration(experiment: ExperimentSummary): string {
    return formatDuration(experiment.fitSeconds) || '—';
  }

  configText(experiment: ExperimentSummary): string {
    return describeConfig(experiment.config, null);
  }

  speedText(experiment: ExperimentDetail): string {
    if (experiment.predictionSeconds === null) return '—';
    const rows = experiment.metrics?.evaluation?.rows;
    if (!rows)
      return `${experiment.predictionSeconds.toLocaleString('es-ES', { maximumFractionDigits: 3 })} s`;
    const perThousand = (experiment.predictionSeconds / rows) * 1000;
    return `${perThousand.toLocaleString('es-ES', { maximumFractionDigits: 3 })} s por 1.000 filas`;
  }

  evaluationText(experiment: ExperimentDetail): string {
    return describeEvaluationSet(experiment.metrics?.evaluation) ?? '—';
  }

  importanceText(value: number | null): string {
    return value === null ? '—' : value.toLocaleString('es-ES', { maximumFractionDigits: 4 });
  }

  selectGroupColumn(column: string): void {
    this.groupColumn = column;
    const ids = this.compared.map((e) => e.id);
    forkJoin(
      ids.map((id) =>
        this._experimentsService.groups(this.selectedProjectId!, id, column).pipe(
          map((analysis) => analysis.report),
          catchError(() => of(null)),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((reports) => {
        if (ids.join() !== this.compared.map((e) => e.id).join()) return;
        this.groupReports = reports;
        this._cdr.markForCheck();
      });
  }

  worstGroup(report: GroupReport | null): string {
    const worst = report?.groups.find((g) => g.worst);
    if (!worst) return report ? 'Ninguno destaca' : '—';
    const value =
      report!.metric === 'accuracy'
        ? `${pct(worst.metric!)} de aciertos`
        : `error medio ${worst.metric!.toLocaleString('es-ES', { maximumFractionDigits: 2 })}`;
    return `${worst.group} (${value})`;
  }

  gapText(value: number | null | undefined): string {
    if (value === null || value === undefined) return '—';
    return `${pct(value)} · ${GAP_LABELS[gapLevel(value)]}`;
  }

  private _loadGroupColumns(): void {
    const ids = this.compared.map((e) => e.id);
    this.groupColumns = [];
    this.groupColumn = null;
    this.groupReports = [];
    if (ids.length < 2) return;
    forkJoin(
      ids.map((id) =>
        this._experimentsService.groups(this.selectedProjectId!, id).pipe(
          map((analysis) => analysis.available),
          catchError(() => of([] as string[])),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((lists) => {
        if (ids.join() !== this.compared.map((e) => e.id).join()) return;
        this.groupColumns = lists[0].filter((c) => lists.every((l) => l.includes(c)));
        this._cdr.markForCheck();
      });
  }

  private _updateSelection(ids: number[]): void {
    this.selectedIds = ids;
    if (ids.length < 2) {
      this._setCompared([]);
      return;
    }
    this.isLoadingComparison = true;
    forkJoin(ids.map((id) => this._detail(id)))
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe((details) => {
        // Ignore an answer that arrives after the user changed the selection again.
        if (ids !== this.selectedIds) return;
        this.isLoadingComparison = false;
        if (details === null) {
          this.loadError = 'No se pudo cargar el detalle de los experimentos elegidos.';
          this._setCompared([]);
        } else {
          this.loadError = null;
          this._setCompared(details);
        }
        this._cdr.markForCheck();
      });
  }

  private _detail(id: number): Observable<ExperimentDetail> {
    const cached = this._detailCache.get(id);
    if (cached) return of(cached);
    return this._experimentsService.get(this.selectedProjectId!, id).pipe(
      map((detail) => {
        this._detailCache.set(id, detail);
        return detail;
      }),
    );
  }

  private _setCompared(details: ExperimentDetail[]): void {
    this.compared = details;
    const comparable: ComparableExperiment[] = details.map((d) => ({
      id: d.id,
      mainMetric: d.mainMetric,
      predictionSeconds: d.predictionSeconds,
      config: d.config,
      evaluation: d.metrics?.evaluation ?? null,
    }));
    this.sentence = comparisonSentence(comparable);
    this.warning = comparabilityWarning(comparable);
    this.metricRows = comparisonMetricRows(details.map((d) => d.metrics));
    this.importanceRows = featureImportanceDiff(details.map((d) => d.featureImportance));
    const withRoc = details.filter((d) => (d.metrics?.rocCurve?.fpr.length ?? 0) > 0);
    this.rocSeries =
      withRoc.length === details.length
        ? withRoc.map((d) => ({
            label: this.label(d),
            auc: d.metrics?.rocAuc ?? null,
            fpr: d.metrics!.rocCurve!.fpr,
            tpr: d.metrics!.rocCurve!.tpr,
          }))
        : [];
    this._loadGroupColumns();
  }
}
