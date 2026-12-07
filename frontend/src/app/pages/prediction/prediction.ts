import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { catchError, filter, forkJoin, map, Observable, of, switchMap } from 'rxjs';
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
import { shapCostMessage } from '../../core/utils/shap-cost';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PredictionDirective } from './prediction.directive';
import { AuthService } from '../../core/services/auth/auth.service';
import { MatDialog } from '@angular/material/dialog';
import { LibShapDialog } from './components/lib-shap-dialog/lib-shap-dialog';
import { LibGlossaryLegend } from '../../shared/components/lib-glossary-legend/lib-glossary-legend';
import { DataColumnDefinition } from '../../core/interfaces/column-def.interface';
import { LibPageHeader } from '../../shared/components/lib-page-header/lib-page-header';
import { LibPredictionSetupCard } from './components/lib-prediction-setup-card/lib-prediction-setup-card';
import { LibPredictionResults } from './components/lib-prediction-results/lib-prediction-results';
import { LibPredictionMetrics } from './components/lib-prediction-metrics/lib-prediction-metrics';
import { LibInfoCard } from '../../shared/components/lib-info-card/lib-info-card';
import { LibExpectedColumns } from './components/lib-expected-columns/lib-expected-columns';
import { NotificationService } from '../../core/services/notification.service';
import { LibExperimentsList } from '../../shared/components/lib-experiments-list/lib-experiments-list';
import { LibModelCard } from '../../shared/components/lib-model-card/lib-model-card';
import { ExperimentsService } from '../../core/services/experiments/experiments.service';
import { ExperimentDetail } from '../../core/interfaces/experiment.interface';

@Component({
  selector: 'app-prediction',
  standalone: true,
  imports: [
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    LibGlossaryLegend,
    LibPageHeader,
    LibPredictionSetupCard,
    LibPredictionResults,
    LibPredictionMetrics,
    LibInfoCard,
    LibExpectedColumns,
    LibExperimentsList,
    LibModelCard,
  ],
  templateUrl: './prediction.html',
  styleUrl: './prediction.scss',
})
export class Prediction extends PredictionDirective implements OnInit {
  availableModels: PredictionModel[] = [];
  private _shapCostByProject = new Map<number, ShapCost | null>();

  metricsData: MetricsResponse | null = null;
  featureImportanceData: Record<string, number> | null = null;
  isMetricsExpanded = false;

  isLoading = false;
  errorMessage: string | null = null;

  selectedFile: File | null = null;
  predictionResults: BatchPredictionRow[] = [];
  isPredicting = false;
  predictionErrorMessage: string | null = null;
  currentStep = 1;
  dataDictionary: DataColumnDefinition[] = [];
  bestModelName: string | null = null;
  private _bestModelRequestId = 0;
  private _metricsRequestId = 0;
  private _cdr = inject(ChangeDetectorRef);
  private _metricsService = inject(MetricsService);
  private _experimentsService = inject(ExperimentsService);
  activeExperiment: ExperimentDetail | null = null;
  private _predictionService = inject(PredictionService);
  private _authService = inject(AuthService);
  private _dialog = inject(MatDialog);
  private _notificationService = inject(NotificationService);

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

  get hasFeatureImportanceData(): boolean {
    return !!this.featureImportanceData && Object.keys(this.featureImportanceData).length > 0;
  }

  get isExpertUser(): boolean {
    const experienceLevel = this._authService.getUserExpLevel();
    return experienceLevel === 'Alto';
  }

  getProblemTypeLabel(problemType: string | undefined): string {
    if (!problemType) return '';
    const labelMap: Record<string, string> = {
      binary: 'Clasificación Binaria',
      multiclass: 'Clasificación Multiclase',
      regression: 'Regresión',
      time_series: 'Serie Temporal',
    };

    return labelMap[problemType.toLowerCase()] || problemType;
  }

  logout() {
    this._authService.logout();
  }

  ngOnInit(): void {
    this._restoreSelectedProject();
    this._loadReadyModels();
    this._watchSelectedProjectChanges();
  }

  private _restoreSelectedProject(): void {
    const storedProjectId = localStorage.getItem('selectedProjectId');
    if (!storedProjectId) {
      return;
    }

    const parsedProjectId = Number(storedProjectId);
    if (Number.isNaN(parsedProjectId)) {
      return;
    }

    this.form.patchValue({ selectedProjectId: parsedProjectId });
    this._loadBestModel(parsedProjectId);
    this._loadDataDictionary(parsedProjectId);
    this._loadAllMetrics(parsedProjectId);
  }

  private _loadReadyModels(): void {
    this._predictionService.getReadyModels().subscribe({
      next: (response: PredictionModel[]) => {
        this.availableModels = response;
      },
    });
  }

  private _watchSelectedProjectChanges(): void {
    const selectedProjectControl = this.form.get('selectedProjectId');
    selectedProjectControl?.valueChanges.subscribe((value) => {
      const projectId = Number(value);

      if (Number.isNaN(projectId) || projectId <= 0) {
        this.dataDictionary = [];
        this.bestModelName = null;
        this._clearMetricsState();
        return;
      }

      localStorage.setItem('selectedProjectId', String(projectId));
      this.dataDictionary = [];
      this.predictionResults = [];
      this._loadBestModel(projectId);
      this._loadDataDictionary(projectId);
      this._loadAllMetrics(projectId);
    });
  }

  /** Another experiment of the selected project now answers predictions. */
  onActiveExperimentChanged(): void {
    const projectId = this.selectedProjectId;
    if (!projectId) return;
    this._loadReadyModels();
    this._loadBestModel(projectId);
    this._loadAllMetrics(projectId);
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

    this._predictionService.downloadOpenmlTest(taskId).subscribe({
      next: (blob: Blob) => this._downloadBlob(blob, `openml_${taskId}_test.csv`),
      error: (err) => {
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
      this.predictionErrorMessage = 'Selecciona un modelo y un dataset para predecir.';
      return;
    }

    this.isPredicting = true;
    this.predictionErrorMessage = null;
    this.predictionResults = [];
    this._predictionService.predictBatch(modelId, this.selectedFile).subscribe({
      next: (response) => this._applyBatchPredictionResults(response.predictions),
      error: (err) => {
        console.error('Error en predicción masiva:', err);
        this.isPredicting = false;
        const alertMessage =
          'El dataset subido no coincide con el modelo. Asegúrate de que contiene las mismas columnas que se esperan. Por favor sube otro archivo.';
        this._notificationService.showNotification(alertMessage, 'Cerrar', 5000);
        this.predictionErrorMessage = alertMessage;
      },
    });
  }

  goToModelSelection(): void {
    this.currentStep = 1;
    this._refreshViewAfterCurrentCheck();
  }

  shapExplanation(rowId: number): void {
    const filaSeleccionada = this.predictionResults.find((r) => r.rowId === rowId);

    if (!filaSeleccionada) return;

    const projectId = this.selectedProjectId;

    if (!projectId) {
      console.error('No model selected');
      return;
    }

    // Warn first when the explanation will be slow (big ensembles, many columns).
    this._shapCost(projectId)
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
        filter((confirmed) => confirmed === true),
      )
      .subscribe(() => this._explainRow(projectId, filaSeleccionada.originalData));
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

  private _explainRow(projectId: number, originalData: Record<string, unknown>): void {
    this._predictionService.getShapExplanation(projectId, originalData).subscribe({
      next: (shapJson: ShapData) => {
        this._dialog.open(LibShapDialog, {
          width: '700px',
          data: shapJson,
          disableClose: false,
        });
      },
      error: (err: unknown) => {
        console.error('Error al calcular SHAP:', err);
        this._notificationService.showNotification(
          'No se pudo calcular la explicabilidad para esta fila.',
          'Cerrar',
          3000,
        );
      },
    });
  }

  private _loadDataDictionary(projectId: number): void {
    this._predictionService.getDataDictionary(projectId).subscribe({
      next: (response: DataColumnDefinition[]) => {
        this.dataDictionary = response.filter((col) => !col.isTarget);
      },
      error: (err) => {
        this.dataDictionary = [];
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
      experiment: this._experimentsService
        .getActive(projectId)
        .pipe(catchError(() => of(null))),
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

        console.error('Error al cargar metricas:', err);
        this.errorMessage = 'No se pudieron cargar las metricas del modelo seleccionado.';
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
    this.isMetricsExpanded = false;
  }

  private _downloadBlob(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.URL.revokeObjectURL(url);
  }

  private _applyBatchPredictionResults(predictions: BatchPredictionRow[]): void {
    this.predictionResults = predictions;
    this.isPredicting = false;
    this.currentStep = 2;
    this.isMetricsExpanded = false;
    this._refreshViewAfterCurrentCheck();
  }

  private _refreshViewAfterCurrentCheck(): void {
    setTimeout(() => this._cdr.markForCheck());
  }
}
