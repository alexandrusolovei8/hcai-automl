import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  effect,
  inject,
  OnInit,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import {
  catchError,
  filter,
  forkJoin,
  map,
  Observable,
  of,
  Subscription,
  switchMap,
  tap,
} from 'rxjs';
import { MetricsService } from '../../core/services/prediction/metrics.service';
import { PredictionService } from '../../core/services/prediction/prediction.service';
import {
  BatchPredictionRow,
  DatasetAttributeItem,
  MetricsResponse,
  PredictionModel,
  ShapCost,
  ShapData,
} from '../../core/interfaces/prediction.interface';
import { confirmAction } from '../../shared/components/lib-confirm-dialog/lib-confirm-dialog';
import { apiErrorMessage } from '../../core/utils/api-error';
import { downloadBlob } from '../../core/utils/download';
import { shapCostMessage } from '../../core/utils/shap-cost';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PredictionDirective } from './prediction.directive';
import { AuthService } from '../../core/services/auth/auth.service';
import { MatDialog } from '@angular/material/dialog';
import { LibShapDialog } from './components/lib-shap-dialog/lib-shap-dialog';
import { DataColumnDefinition } from '../../core/interfaces/column-def.interface';
import { LibPageHeader } from '../../shared/components/lib-page-header/lib-page-header';
import { LibPredictionSetupCard } from './components/lib-prediction-setup-card/lib-prediction-setup-card';
import { LibPredictionResults } from './components/lib-prediction-results/lib-prediction-results';
import { LibPredictionMetrics } from './components/lib-prediction-metrics/lib-prediction-metrics';
import { LibPageCard } from '../../shared/components/lib-page-card/lib-page-card';
import { LibInfoCard } from '../../shared/components/lib-info-card/lib-info-card';
import { LibBatchForm } from './components/lib-batch-form/lib-batch-form';
import { LibWhatIf } from './components/lib-what-if/lib-what-if';
import { NotificationService } from '../../core/services/notification.service';
import { LibExperimentsList } from '../../shared/components/lib-experiments-list/lib-experiments-list';
import { LibModelCard } from '../../shared/components/lib-model-card/lib-model-card';
import { ExperimentsService } from '../../core/services/experiments/experiments.service';
import { ExperimentDetail } from '../../core/interfaces/experiment.interface';

@Component({
  selector: 'app-prediction',
  standalone: true,
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTabsModule,
    RouterLink,
    LibPageHeader,
    LibPredictionSetupCard,
    LibPredictionResults,
    LibPredictionMetrics,
    LibInfoCard,
    LibPageCard,
    LibBatchForm,
    LibWhatIf,
    LibExperimentsList,
    LibModelCard,
  ],
  templateUrl: './prediction.html',
  styleUrl: './prediction.scss',
})
export class Prediction extends PredictionDirective implements OnInit {
  availableModels: PredictionModel[] = [];
  isLoadingModels = true;
  modelsError: string | null = null;
  private _shapCostByProject = new Map<number, ShapCost | null>();

  metricsData: MetricsResponse | null = null;
  featureImportanceData: Record<string, number> | null = null;
  isMetricsExpanded = true;

  isLoading = false;
  errorMessage: string | null = null;

  selectedFile: File | null = null;
  predictionResults: BatchPredictionRow[] = [];
  isPredicting = false;
  isDownloadingTest = false;
  /** Row whose SHAP explanation is being calculated. */
  explainingRowId: number | null = null;
  predictionErrorMessage: string | null = null;
  currentStep = 1;
  dataDictionary: DataColumnDefinition[] = [];
  bestModelName: string | null = null;
  private _bestModelRequestId = 0;
  private _metricsRequestId = 0;
  private _batchRequest?: Subscription;
  private _explainRequest?: Subscription;
  private _cdr = inject(ChangeDetectorRef);
  private _destroyRef = inject(DestroyRef);
  private _metricsService = inject(MetricsService);
  private _experimentsService = inject(ExperimentsService);
  activeExperiment: ExperimentDetail | null = null;
  private _predictionService = inject(PredictionService);
  private _authService = inject(AuthService);
  private _dialog = inject(MatDialog);
  private _notificationService = inject(NotificationService);
  private _lastLevel = this._authService.getUserExpLevel();

  constructor() {
    super();
    // Only experts see the model name, so switching level in the navbar may need it.
    effect(() => {
      const level = this._authService.getUserExpLevel();
      untracked(() => {
        if (level === this._lastLevel) return;
        this._lastLevel = level;
        if (this.selectedProjectId) this._loadBestModel(this.selectedProjectId);
      });
    });
  }

  get selectedProjectId(): number | null {
    const rawValue = this.form.get('selectedProjectId')?.value;
    if (rawValue === null || rawValue === undefined) {
      return null;
    }

    const parsedValue = Number(rawValue);
    return Number.isNaN(parsedValue) ? null : parsedValue;
  }

  get selectedModel(): PredictionModel | undefined {
    if (!this.selectedProjectId) {
      return undefined;
    }

    return this.availableModels.find((model) => model.id === this.selectedProjectId);
  }

  get selectedProblemType(): string | undefined {
    return this.selectedModel?.problemType;
  }

  get selectedOpenmlTaskId(): number | null {
    return this.selectedModel?.openmlTaskId ?? null;
  }

  get selectedDatasetDescription(): string | null {
    return this.selectedModel?.datasetDescription ?? null;
  }

  get selectedDatasetAttributes(): DatasetAttributeItem[] {
    return this.selectedModel?.datasetAttributes ?? [];
  }

  get isTimeSeriesProblem(): boolean {
    return this.selectedProblemType === 'time_series';
  }

  get isExpertUser(): boolean {
    const experienceLevel = this._authService.getUserExpLevel();
    return experienceLevel === 'Alto';
  }

  getProblemTypeLabel(problemType: string | undefined): string {
    if (!problemType) return '';
    const labelMap: Record<string, string> = {
      binary: 'Clasificación binaria',
      multiclass: 'Clasificación multiclase',
      regression: 'Regresión',
      time_series: 'Serie temporal',
    };

    return labelMap[problemType.toLowerCase()] || problemType;
  }

  ngOnInit(): void {
    this._watchSelectedProjectChanges();
    this.loadModels();
  }

  loadModels(): void {
    this.isLoadingModels = true;
    this.modelsError = null;
    this._predictionService
      .getReadyModels()
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: (models) => {
          this.availableModels = models;
          this.isLoadingModels = false;
          this._restoreSelectedProject();
          this._refreshViewAfterCurrentCheck();
        },
        error: (error) => {
          this.isLoadingModels = false;
          this.modelsError = apiErrorMessage(error, 'No se pudieron cargar tus modelos.');
          this._refreshViewAfterCurrentCheck();
        },
      });
  }

  /** Select the model used last time, or the only one there is. */
  private _restoreSelectedProject(): void {
    if (this.selectedModel) return;
    const stored = Number(localStorage.getItem('selectedProjectId'));
    const model =
      this.availableModels.find((m) => m.id === stored) ??
      (this.availableModels.length === 1 ? this.availableModels[0] : undefined);
    if (model) {
      this.form.patchValue({ selectedProjectId: model.id });
    } else {
      // The project was deleted, or it belongs to another account.
      localStorage.removeItem('selectedProjectId');
    }
  }

  private _watchSelectedProjectChanges(): void {
    const selectedProjectControl = this.form.get('selectedProjectId');
    selectedProjectControl?.valueChanges
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((value) => {
        const projectId = Number(value);
        this._cancelPredictions();

        if (Number.isNaN(projectId) || projectId <= 0) {
          this.dataDictionary = [];
          this.bestModelName = null;
          this._clearMetricsState();
          return;
        }

        localStorage.setItem('selectedProjectId', String(projectId));
        this.dataDictionary = [];
        this._loadBestModel(projectId);
        this._loadDataDictionary(projectId);
        this._loadAllMetrics(projectId);
      });
  }

  /** Another experiment of the selected project now answers predictions. */
  onActiveExperimentChanged(): void {
    const projectId = this.selectedProjectId;
    if (!projectId) return;
    this._shapCostByProject.delete(projectId);
    this._cancelPredictions();
    this.loadModels();
    this._loadBestModel(projectId);
    this._loadAllMetrics(projectId);
  }

  /** Results and requests in flight belong to the model that made them. */
  private _cancelPredictions(): void {
    this._batchRequest?.unsubscribe();
    this._explainRequest?.unsubscribe();
    this.isPredicting = false;
    this.explainingRowId = null;
    this.predictionResults = [];
    this.predictionErrorMessage = null;
    this.currentStep = 1;
  }

  toggleMetricsPanel(): void {
    this.isMetricsExpanded = !this.isMetricsExpanded;
    this._refreshViewAfterCurrentCheck();
  }

  private _loadBestModel(projectId: number): void {
    const requestId = ++this._bestModelRequestId;
    this.bestModelName = null;

    if (!this.isExpertUser) {
      return;
    }

    this._predictionService.getBestModel(projectId).subscribe({
      next: (response) => {
        if (requestId !== this._bestModelRequestId || this.selectedProjectId !== projectId) {
          return;
        }

        this.bestModelName = response.bestModel;
        this._refreshViewAfterCurrentCheck();
      },
      error: () => {
        if (requestId !== this._bestModelRequestId || this.selectedProjectId !== projectId) {
          return;
        }

        this.bestModelName = null;
      },
    });
  }

  onFileSelected(event: File): void {
    this.selectedFile = event;
    this.predictionErrorMessage = null;
    this.predictionResults = [];
  }

  downloadOpenmlTest(): void {
    const taskId = this.selectedOpenmlTaskId;
    if (!taskId) {
      return;
    }

    this.isDownloadingTest = true;
    this._predictionService.downloadOpenmlTest(taskId).subscribe({
      next: (blob: Blob) => {
        this.isDownloadingTest = false;
        downloadBlob(blob, `openml_${taskId}_test.csv`);
        this._refreshViewAfterCurrentCheck();
      },
      error: (err) => {
        this.isDownloadingTest = false;
        this._refreshViewAfterCurrentCheck();
        console.error('Error al descargar test de OpenML:', err);
        this._notificationService.showNotification(
          'No se pudo descargar el test de OpenML.',
          'Cerrar',
          3000,
        );
      },
    });
  }

  makeBatchPrediction(): void {
    const modelId = this.selectedProjectId;
    if (!modelId || !this.selectedFile) {
      this.predictionErrorMessage = 'Elige un modelo y un archivo para predecir.';
      return;
    }

    this.isPredicting = true;
    this.predictionErrorMessage = null;
    this.predictionResults = [];
    this._batchRequest = this._predictionService
      .predictBatch(modelId, this.selectedFile)
      .subscribe({
        next: (response) => this._applyBatchPredictionResults(response.predictions),
        error: (err) => {
          console.error('Error en predicción masiva:', err);
          this.isPredicting = false;
          this.predictionErrorMessage = apiErrorMessage(
            err,
            'No se pudieron calcular las predicciones. Comprueba que el archivo tiene las columnas que espera el modelo e inténtalo otra vez.',
          );
          this._refreshViewAfterCurrentCheck();
        },
      });
  }

  goToModelSelection(): void {
    this.currentStep = 1;
    this._refreshViewAfterCurrentCheck();
  }

  shapExplanation(rowId: number): void {
    const row = this.predictionResults.find((r) => r.rowId === rowId);
    if (!row || this.explainingRowId !== null) return;

    const projectId = this.selectedProjectId;

    if (!projectId) return;

    this.explainingRowId = rowId;
    // Warn first when the explanation will be slow (big ensembles, many columns).
    this._explainRequest = this._shapCost(projectId)
      .pipe(
        switchMap((cost) =>
          cost?.slow
            ? confirmAction(this._dialog, {
                title: 'Esta explicación puede tardar',
                message: shapCostMessage(cost),
                confirmLabel: 'Calcular igualmente',
              })
            : of(true),
        ),
        tap((confirmed) => {
          if (!confirmed) this._stopExplaining();
        }),
        filter((confirmed) => confirmed === true),
        switchMap(() => this._predictionService.getShapExplanation(projectId, row.originalData)),
      )
      .subscribe({
        next: (shap: ShapData) => {
          this._stopExplaining();
          this._dialog.open(LibShapDialog, { width: '760px', maxWidth: '95vw', data: shap });
        },
        error: (err: unknown) => {
          this._stopExplaining();
          console.error('Error al calcular SHAP:', err);
          this._notificationService.showNotification(
            apiErrorMessage(err, 'No se pudo calcular la explicación de esta fila.'),
            'Cerrar',
            5000,
          );
        },
      });
  }

  private _shapCost(projectId: number): Observable<ShapCost | null> {
    const cached = this._shapCostByProject.get(projectId);
    if (cached !== undefined) return of(cached);
    return this._predictionService.getShapCost(projectId).pipe(
      catchError(() => of(null)),
      map((cost) => {
        this._shapCostByProject.set(projectId, cost);
        return cost;
      }),
    );
  }

  private _stopExplaining(): void {
    this.explainingRowId = null;
    this._refreshViewAfterCurrentCheck();
  }

  private _loadDataDictionary(projectId: number): void {
    this._predictionService.getDataDictionary(projectId).subscribe({
      next: (response: DataColumnDefinition[]) => {
        if (this.selectedProjectId !== projectId) return;
        this.dataDictionary = response.filter((col) => !col.isTarget);
        this._refreshViewAfterCurrentCheck();
      },
      error: (err) => {
        if (this.selectedProjectId !== projectId) return;
        this.dataDictionary = [];
        this._refreshViewAfterCurrentCheck();
        console.error('Error cargando diccionario de datos:', err);
      },
    });
  }

  private _loadAllMetrics(projectId: number): void {
    const requestId = ++this._metricsRequestId;
    this.isLoading = true;
    this.errorMessage = null;
    this.metricsData = null;
    this.featureImportanceData = null;
    this.activeExperiment = null;

    forkJoin({
      metrics: this._metricsService.getMetrics(projectId),
      importance: this._metricsService
        .getFeatureImportance(projectId)
        .pipe(catchError(() => of({} as Record<string, number>))),
      experiment: this._experimentsService.getActive(projectId).pipe(catchError(() => of(null))),
    }).subscribe({
      next: ({ metrics, importance, experiment }) => {
        if (requestId !== this._metricsRequestId || this.selectedProjectId !== projectId) {
          return;
        }

        this.activeExperiment = experiment;
        this.metricsData = metrics;
        this.featureImportanceData =
          importance && Object.keys(importance).length > 0 ? importance : null;
        this.isLoading = false;
        this._refreshViewAfterCurrentCheck();
      },
      error: (err) => {
        if (requestId !== this._metricsRequestId || this.selectedProjectId !== projectId) {
          return;
        }

        console.error('Error al cargar métricas:', err);
        this.errorMessage = 'No se pudieron cargar las métricas del modelo seleccionado.';
        this.isLoading = false;
        this._refreshViewAfterCurrentCheck();
      },
    });
  }

  private _clearMetricsState(): void {
    this._metricsRequestId++;
    this.activeExperiment = null;
    this.metricsData = null;
    this.featureImportanceData = null;
    this.isLoading = false;
    this.errorMessage = null;
  }

  private _applyBatchPredictionResults(predictions: BatchPredictionRow[]): void {
    this.predictionResults = predictions;
    this.isPredicting = false;
    this.currentStep = 2;
    this._refreshViewAfterCurrentCheck();
  }

  private _refreshViewAfterCurrentCheck(): void {
    setTimeout(() => this._cdr.markForCheck());
  }
}
