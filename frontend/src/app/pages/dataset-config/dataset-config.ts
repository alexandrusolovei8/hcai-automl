import { ChangeDetectorRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth/auth.service';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatDialog } from '@angular/material/dialog';
import { DatasetConfigService } from '../../core/services/dataset-config/dataset-config.service';
import { MetricsService } from '../../core/services/prediction/metrics.service';
import { DatasetConfigDirective } from './dataset-config.directive';
import { ColumnDefinition } from '../../core/interfaces/column-def.interface';
import { NotificationService } from '../../core/services/notification.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { TrainingMonitorService } from '../../core/services/training-monitor/training-monitor.service';
import { PredictionService } from '../../core/services/prediction/prediction.service';
import { LoadedSample, SampleDataset } from '../../core/interfaces/sample-dataset.interface';
import { LibSampleDatasets } from './components/lib-sample-datasets/lib-sample-datasets';
import { ExperimentsService } from '../../core/services/experiments/experiments.service';
import { DataQualityService } from '../../core/services/data-quality/data-quality.service';
import { DataQualityReport } from '../../core/interfaces/data-quality.interface';
import { LibDataQuality } from '../../shared/components/lib-data-quality/lib-data-quality';
import { LibGroupAnalysis } from '../../shared/components/lib-group-analysis/lib-group-analysis';
import { DEFAULT_TRAINING_CONFIG } from '../../core/services/experiments/experiment.mapper';
import {
  TrainingConfig,
  TrainingOptions,
  TrainingProgress,
} from '../../core/interfaces/experiment.interface';
import { trainingProgressPercent, trainingProgressText } from '../../core/utils/training-config';
import {
  catchError,
  filter,
  finalize,
  forkJoin,
  of,
  Subject,
  switchMap,
  takeUntil,
  takeWhile,
  timer,
} from 'rxjs';
import {
  DatasetSourceType,
  ProjectConfiguration,
  SaveConfigResult,
  TrainingStatus,
} from '../../core/interfaces/dataset-config.interface';
import { MetricsResponse } from '../../core/interfaces/prediction.interface';
import { LibPageHeader } from '../../shared/components/lib-page-header/lib-page-header';
import { LibPageCard } from '../../shared/components/lib-page-card/lib-page-card';
import { LibDatasetSourceCard } from './components/lib-dataset-source-card/lib-dataset-source-card';
import { LibDatasetColumnsStep } from './components/lib-dataset-columns-step/lib-dataset-columns-step';
import { LibDatasetMetadataCard } from './components/lib-dataset-metadata-card/lib-dataset-metadata-card';
import { LibStepActions } from './components/lib-step-actions/lib-step-actions';
import { LibStepIndicator } from '../../shared/components/lib-step-indicator/lib-step-indicator';
import { LibPredictionMetrics } from '../prediction/components/lib-prediction-metrics/lib-prediction-metrics';
import { LibTrainingConfig } from './components/lib-training-config/lib-training-config';
import { LibExperimentsList } from '../../shared/components/lib-experiments-list/lib-experiments-list';
import { confirmAction } from '../../shared/components/lib-confirm-dialog/lib-confirm-dialog';
import { LibModelCard } from '../../shared/components/lib-model-card/lib-model-card';
import { ExperimentDetail, ProjectOverview } from '../../core/interfaces/experiment.interface';
import { retryWhileServerRestarts } from '../../core/utils/server-restart-retry';
import {
  missingTestColumns,
  testFileMissingColumnsNote,
  testFileTargetProblem,
} from '../../core/utils/test-file-columns';

@Component({
  selector: 'app-dataset-config',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    RouterLink,
    LibSampleDatasets,
    LibPageHeader,
    LibPageCard,
    LibDatasetSourceCard,
    LibDatasetColumnsStep,
    LibDatasetMetadataCard,
    LibStepActions,
    LibStepIndicator,
    LibDataQuality,
    LibGroupAnalysis,
    LibPredictionMetrics,
    LibTrainingConfig,
    LibExperimentsList,
    LibModelCard,
  ],
  templateUrl: './dataset-config.html',
  styleUrl: './dataset-config.scss',
})
export class DatasetConfig extends DatasetConfigDirective implements OnInit, OnDestroy {
  private readonly _trainingPollIntervalMs = 3000;
  /** True while the status poll waits for a restarting server. */
  isReconnecting = false;

  private _authService = inject(AuthService);
  private _datasetConfigService = inject(DatasetConfigService);
  private _metricsService = inject(MetricsService);
  private _notificationService = inject(NotificationService);
  private _experimentsService = inject(ExperimentsService);
  private _dataQualityService = inject(DataQualityService);
  private _dataQuality$ = new Subject<void>();
  private _dialog = inject(MatDialog);
  private _cdr = inject(ChangeDetectorRef);
  private _destroy$ = new Subject<void>();
  private _stopPolling$ = new Subject<void>();
  private _route = inject(ActivatedRoute);
  private _router = inject(Router);
  private _monitor = inject(TrainingMonitorService);
  private _predictionService = inject(PredictionService);

  samples: SampleDataset[] = [];
  loadingSampleKey: string | null = null;
  userFile: File | null = null;
  testFile: File | null = null;
  /** True while the files of step 1 are being uploaded and read. */
  isLoadingColumns = false;
  /** Training columns the separate test file lacks ("Dos archivos" only). */
  missingInTestFile: string[] = [];
  problemType = 'classification';
  datasetSource: DatasetSourceType = 'file';
  openmlTaskId = '';
  datasetName = '';
  datasetScope = '';
  datasetCriticality = '';
  datasetPath = '';
  testDatasetPath: string | null = null;
  datasetDescription: string | null = null;
  openmlDescribedColumns = 0;
  detectedColumns: ColumnDefinition[] = [];
  selectedTarget: ColumnDefinition | null = null;
  selectedTimeColumn: ColumnDefinition | null = null;
  selectedIdColumns: ColumnDefinition[] = [];
  currentStep = 1;
  readonly trainingSteps = ['Datos', 'Columnas', 'Configuración', 'Resultados'];
  dataQualityReport: DataQualityReport | null = null;
  isLoadingDataQuality = false;
  dataQualityError = false;
  isSaving = false;
  trainingProjectId: number | null = null;
  trainingStatus: string | null = null;
  trainingProblemType: string | null = null;
  trainingErrorMessage: string | null = null;
  metricsData: MetricsResponse | null = null;
  featureImportanceData: Record<string, number> | null = null;
  isLoadingTrainingResults = false;
  trainingConfig: TrainingConfig = { ...DEFAULT_TRAINING_CONFIG };
  trainingOptions: TrainingOptions | null = null;
  trainingExperimentId: number | null = null;
  trainingProgress: TrainingProgress | null = null;
  isRetrainFormOpen = false;
  isStartingRetrain = false;
  experimentsRefreshKey = 0;
  activeExperiment: ExperimentDetail | null = null;

  get isTimeSeries(): boolean {
    return this.problemType === 'time_series';
  }

  get isOpenML(): boolean {
    return this.datasetSource === 'openml';
  }

  get isExpertUser(): boolean {
    const experienceLevel = this._authService.getUserExpLevel();
    return experienceLevel === 'Alto';
  }

  get isTrainingInProgress(): boolean {
    return this.trainingStatus === 'pending' || this.trainingStatus === 'training';
  }

  get trainingProgressPercent(): number | null {
    return trainingProgressPercent(this.trainingProgress);
  }

  get trainingProgressText(): string {
    return trainingProgressText(this.trainingProgress);
  }

  get isCancelRequested(): boolean {
    return !!this.trainingProgress?.cancelRequested;
  }

  /** False when the test set comes from a second file or from OpenML. */
  get usesHoldout(): boolean {
    return this.datasetSource === 'file';
  }

  get defaultTimeLimit(): number | null {
    if (!this.trainingOptions) return null;
    return this.isTimeSeries
      ? this.trainingOptions.defaultTimeLimit.timeSeries
      : this.trainingOptions.defaultTimeLimit.tabular;
  }

  /** Problem type for the config form: the trained type once known. */
  get configProblemType(): string {
    return this.trainingProblemType ?? this.problemType;
  }

  get trainingStatusTitle(): string {
    switch (this.trainingStatus) {
      case 'ready':
        return 'Entrenamiento finalizado';
      case 'failed':
        return 'El entrenamiento no se pudo completar';
      case 'cancelled':
        return 'Entrenamiento cancelado';
      case 'training':
        return 'Entrenando el modelo';
      case 'pending':
        return 'Preparando el entrenamiento';
      default:
        return 'Listo para entrenar';
    }
  }

  get trainingStatusDescription(): string {
    if (this.trainingStatus === 'ready') {
      return 'Estas métricas y gráficas se calculan con datos que el modelo no vio durante el entrenamiento.';
    }

    if (this.trainingStatus === 'failed') {
      return 'Revisa la configuración y vuelve a intentarlo.';
    }

    if (this.trainingStatus === 'cancelled') {
      return 'No se ha guardado ningún modelo de este intento. Puedes lanzar otro con la configuración que quieras.';
    }

    if (!this.trainingStatus) {
      return 'Este proyecto todavía no tiene ningún modelo. Elige la configuración y pulsa Entrenar.';
    }

    return 'Puede tardar varios minutos. Puedes seguir en otra pantalla: el aviso del menú te trae de vuelta aquí.';
  }

  ngOnInit(): void {
    this._datasetConfigService
      .getSamples()
      .pipe(
        // The examples are a shortcut: without them the page still works.
        catchError(() => of([])),
        takeUntil(this._destroy$),
      )
      .subscribe((samples) => {
        this.samples = samples;
        this._refreshViewAfterCurrentCheck();
      });
    this._experimentsService
      .getTrainingOptions()
      .pipe(
        catchError(() => of(null)),
        takeUntil(this._destroy$),
      )
      .subscribe((options) => {
        this.trainingOptions = options;
        this._refreshViewAfterCurrentCheck();
      });

    // Re-check the data when the roles change; a newer request cancels the older one.
    this._dataQuality$
      .pipe(
        switchMap(() => {
          this.isLoadingDataQuality = true;
          this.dataQualityError = false;
          return this._dataQualityService
            .check({
              filePath: this.isOpenML ? null : this.datasetPath || null,
              openmlTaskId: this.isOpenML ? Number(this.openmlTaskId) : null,
              target: this.selectedTarget?.columnName ?? null,
              problemType: this.problemType,
              skipColumns: [
                ...(this.selectedTimeColumn ? [this.selectedTimeColumn.columnName] : []),
                ...this.selectedIdColumns.map((c) => c.columnName),
                ...this.trainingConfig.excludedColumns,
              ],
            })
            .pipe(catchError(() => of(null)));
        }),
        takeUntil(this._destroy$),
      )
      .subscribe((report) => {
        this.isLoadingDataQuality = false;
        this.dataQualityError = report === null;
        this.dataQualityReport = report;
        this._refreshViewAfterCurrentCheck();
      });

    this._watchAddress();
  }

  /**
   * ?proyecto=ID shows the training of a project (also after a reload, or from
   * the indicator in the menu); ?ejemplo=KEY opens the form with an example.
   */
  private _watchAddress(): void {
    this._route.queryParamMap.pipe(takeUntil(this._destroy$)).subscribe((params) => {
      const projectId = Number(params.get('proyecto'));
      const sampleKey = params.get('ejemplo');
      if (projectId > 0) {
        if (projectId !== this.trainingProjectId) this._openProject(projectId);
      } else if (this.trainingProjectId !== null) {
        this._resetFormState();
      }
      if (sampleKey) this.loadSample(sampleKey);
    });
  }

  private _setAddress(projectId: number | null): void {
    this._router.navigate([], {
      relativeTo: this._route,
      queryParams: projectId === null ? {} : { proyecto: projectId },
      replaceUrl: true,
    });
  }

  private _openProject(projectId: number): void {
    this._resetFormState();
    this.currentStep = 4;
    this.trainingProjectId = projectId;
    this.trainingStatus = 'pending';

    forkJoin({
      projects: this._experimentsService.listProjects(),
      columns: this._predictionService.getDataDictionary(projectId).pipe(catchError(() => of([]))),
    })
      .pipe(takeUntil(this._stopPolling$), takeUntil(this._destroy$))
      .subscribe({
        next: ({ projects, columns }) => {
          const project = projects.find((p) => p.id === projectId);
          if (!project) {
            this._notificationService.showNotification('Ese proyecto no existe.', 'Cerrar', 4000);
            this.resetForNewDataset();
            return;
          }
          this._fillFromProject(project);
          this.detectedColumns = columns.map((column) => ({
            columnName: column.columnName,
            userDescription: column.description,
            isTarget: column.isTarget,
            isTimeColumn: column.isTimeColumn,
            isIdColumn: column.isIdColumn,
          }));
          if (project.experiments > 0) {
            this._pollTrainingStatus(projectId);
          } else {
            this.trainingStatus = null;
            this.isRetrainFormOpen = true;
          }
          this._refreshViewAfterCurrentCheck();
        },
        error: (error) => {
          this._notifyError(error, 'No se pudo abrir el proyecto.');
          this.resetForNewDataset();
        },
      });
  }

  private _fillFromProject(project: ProjectOverview): void {
    this.datasetName = project.name;
    this.openmlTaskId = project.openmlTaskId ? String(project.openmlTaskId) : '';
    this.datasetSource = project.openmlTaskId
      ? 'openml'
      : project.hasTestFile
        ? 'two_files'
        : 'file';
    this.problemType =
      project.problemType === 'binary' || project.problemType === 'multiclass'
        ? 'classification'
        : (project.problemType ?? 'classification');
    this.trainingProblemType = this._normalizeProblemType(project.problemType);
    this._updateDisplayedColumns();
  }

  loadSample(key: string): void {
    if (this.loadingSampleKey) return;
    this.loadingSampleKey = key;
    this._datasetConfigService
      .loadSample(key)
      .pipe(
        finalize(() => {
          this.loadingSampleKey = null;
          this._refreshViewAfterCurrentCheck();
        }),
        takeUntil(this._destroy$),
      )
      .subscribe({
        next: (sample) => this._applySample(sample),
        error: (error) => this._notifyError(error, 'No se pudo cargar el ejemplo.'),
      });
  }

  private _applySample(sample: LoadedSample): void {
    this._resetFormState();
    this.datasetPath = sample.datasetPath;
    this.datasetName = sample.name;
    this.datasetScope = sample.scope;
    this.datasetCriticality = sample.criticality;
    this.problemType = sample.problemType;
    this.detectedColumns = sample.columns;
    this.selectedTarget = sample.columns.find((c) => c.isTarget) ?? null;
    this.selectedTimeColumn = sample.columns.find((c) => c.isTimeColumn) ?? null;
    this.selectedIdColumns = sample.columns.filter((c) => c.isIdColumn);
    this.trainingConfig = { ...DEFAULT_TRAINING_CONFIG, timeLimit: sample.timeLimit };
    this._updateDisplayedColumns();
    this._goToSecondStep();
    // Everything is decided: go straight to the last step, one click from training.
    this.currentStep = 3;
    this._notificationService.showNotification(
      'Ejemplo listo. Pulsa «Iniciar entrenamiento», o vuelve atrás para ver sus columnas.',
      'Cerrar',
      6000,
    );
  }

  onTrainingConfigChange(config: TrainingConfig): void {
    this.trainingConfig = config;
  }

  ngOnDestroy(): void {
    this._stopPolling$.next();
    this._stopPolling$.complete();
    this._destroy$.next();
    this._destroy$.complete();
  }

  onFileSelected(file: File) {
    this.userFile = file;
  }

  onTestFileSelected(file: File) {
    this.testFile = file;
  }

  private _updateDisplayedColumns() {
    this.displayedColumns =
      this.problemType === 'time_series'
        ? ['name', 'description', 'target', 'timeColumn', 'idColumn']
        : ['name', 'description', 'target'];
  }

  onProblemTypeChange(problemType: string) {
    this.problemType = problemType;
    this._updateDisplayedColumns();
    this._clearTimeSeriesSelection();
  }

  onDatasetSourceChange(source: DatasetSourceType) {
    this.datasetSource = source;
    this.userFile = null;
    this.testFile = null;
    this.datasetPath = '';
    this.testDatasetPath = null;
    this.missingInTestFile = [];
    this.openmlTaskId = '';
    this.datasetDescription = null;
    this._clearColumnSelection();
    this._updateDisplayedColumns();
  }

  getTableColumns() {
    // One upload at a time: repeated clicks used to start several uploads of
    // the same large file and run the backend out of memory.
    if (!this.userFile || this.isLoadingColumns) return;
    this.isLoadingColumns = true;
    this.missingInTestFile = [];

    this._datasetConfigService.sendDataset(this.userFile).subscribe({
      next: (response) => {
        this.datasetPath = response.datasetPath;
        this.datasetDescription = null;
        this.detectedColumns = this._buildColumns(response.columnNames);
        this._clearSelectedColumnRoles();
        this._updateDisplayedColumns();
        this._loadTestDatasetIfNeeded();
      },
      error: (error) => {
        console.error('Error al enviar el dataset:', error);
        this._stopLoadingColumns();
        this._notifyError(error, 'No se pudo subir el dataset.');
      },
    });
  }

  getTableColumnsFromOpenML() {
    const taskId = Number(this.openmlTaskId);
    if (!taskId || Number.isNaN(taskId) || this.isLoadingColumns) return;
    this.isLoadingColumns = true;

    this._datasetConfigService.getOpenMLColumns(taskId).subscribe({
      next: (response) => {
        const descriptionByName = new Map<string, string>(
          response.columnsInfo.map((item) => [item.name, item.description ?? '']),
        );
        this.datasetPath = '';
        this.datasetDescription = response.datasetDescription ?? null;
        this.detectedColumns = this._buildColumns(
          response.columnNames,
          descriptionByName,
          response.labelColumn,
        );
        this.openmlDescribedColumns = this.detectedColumns.filter(
          (col) => col.userDescription.trim() !== '',
        ).length;
        this.selectedTarget = this.detectedColumns.find((col) => col.isTarget) || null;
        this._clearTimeSeriesSelection();
        this._updateDisplayedColumns();
        this._goToSecondStep();
      },
      error: (error) => {
        this._stopLoadingColumns();
        this._notifyError(error, 'No se pudo leer la tarea de OpenML.');
      },
    });
  }

  onTargetChanged(column: ColumnDefinition) {
    this.selectedTarget = column;
    this._dataQuality$.next();
  }

  onTimeColumnChanged(column: ColumnDefinition | null) {
    this.selectedTimeColumn = column;
    this._dataQuality$.next();
  }

  onIdColumnChanged(columns: ColumnDefinition[] | null) {
    this.selectedIdColumns = columns || [];
    this._dataQuality$.next();
  }

  /** Blocks step 2 when the test file lacks the chosen target. */
  get testFileTargetProblem(): string | null {
    return testFileTargetProblem(this.selectedTarget?.columnName ?? null, this.missingInTestFile);
  }

  get testFileMissingColumnsNote(): string | null {
    return testFileMissingColumnsNote(
      this.selectedTarget?.columnName ?? null,
      this.missingInTestFile.filter((c) => !this.trainingConfig.excludedColumns.includes(c)),
    );
  }

  get canProceedFromStep2(): boolean {
    if (!this.selectedTarget) return false;
    if (this.testFileTargetProblem) return false;
    if (this.isTimeSeries && !this.selectedTimeColumn) return false;
    return true;
  }

  goToLastStep() {
    this.currentStep = 3;
    this._refreshViewAfterCurrentCheck();
  }

  goToPreviousStep() {
    if (this.currentStep > 1) {
      this.currentStep--;
    }
  }

  saveConfiguration() {
    this.isSaving = true;
    const configData = this._buildProjectConfiguration();

    this._datasetConfigService
      .saveDatasetConfiguration(configData)
      .pipe(
        switchMap((response: SaveConfigResult) => {
          localStorage.setItem('selectedProjectId', response.projectId.toString());
          return this._datasetConfigService.startTraining(response.projectId, this.trainingConfig);
        }),
        finalize(() => {
          this.isSaving = false;
          this._refreshViewAfterCurrentCheck();
        }),
      )
      .subscribe({
        next: (trainingResult) => {
          this._notificationService.showNotification(
            'Entrenamiento iniciado. Puedes seguir usando la aplicación.',
            'Cerrar',
            3000,
          );
          this.trainingProblemType = this._normalizeProblemType(this.problemType);
          this.currentStep = 4;
          this._followTraining(trainingResult.projectId, trainingResult.experimentId);
        },
        error: (err) => {
          console.error('Error:', err);
          this._notifyError(err, 'No se pudo iniciar el entrenamiento. Revisa la configuración.');
        },
      });
  }

  resetForNewDataset(): void {
    this._resetFormState();
    this._setAddress(null);
  }

  cancelTraining(): void {
    const projectId = this.trainingProjectId;
    const experimentId = this.trainingExperimentId;
    if (!projectId || !experimentId) return;

    confirmAction(this._dialog, {
      title: '¿Cancelar el entrenamiento?',
      message: this.isTimeSeries
        ? 'Las series temporales se detienen al terminar la fase en curso. No se guardará ningún modelo de este intento.'
        : 'Se detiene antes del siguiente modelo y no se guarda ningún modelo de este intento. Los experimentos anteriores no cambian.',
      confirmLabel: 'Cancelar entrenamiento',
      cancelLabel: 'Seguir entrenando',
      destructive: true,
    })
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => this._experimentsService.cancel(projectId, experimentId)),
      )
      .subscribe({
        next: () => {
          if (this.trainingProgress) {
            this.trainingProgress = { ...this.trainingProgress, cancelRequested: true };
          }
          this._refreshViewAfterCurrentCheck();
        },
        error: (error) => this._notifyError(error, 'No se pudo cancelar el entrenamiento.'),
      });
  }

  openRetrainForm(): void {
    confirmAction(this._dialog, {
      title: '¿Entrenar otra vez?',
      message:
        'Se crea un experimento nuevo con la configuración que elijas. El modelo actual se conserva y sigue usándose para predecir hasta que el nuevo termine bien; después puedes elegir cuál usar.',
      confirmLabel: 'Elegir configuración',
    })
      .pipe(filter((confirmed) => confirmed === true))
      .subscribe(() => {
        this.isRetrainFormOpen = true;
        this._refreshViewAfterCurrentCheck();
      });
  }

  /** Another experiment now answers predictions: show its metrics. */
  onActiveExperimentChanged(): void {
    if (this.trainingProjectId) {
      this._loadTrainingResults(this.trainingProjectId);
    }
  }

  /** From the data check: leave a column out of training (step 3 shows it excluded). */
  excludeFromTraining(column: string): void {
    this.trainingConfig = {
      ...this.trainingConfig,
      excludedColumns: [...new Set([...this.trainingConfig.excludedColumns, column])],
    };
    this._notificationService.showNotification(
      `«${column}» no se usará para entrenar. Puedes cambiarlo en el paso de configuración.`,
      'Cerrar',
      4000,
    );
    this._dataQuality$.next();
  }

  /** Mitigation: same configuration as the active run, without one more column. */
  retrainWithout(column: string): void {
    const base = this.activeExperiment?.config ?? this.trainingConfig;
    this.trainingConfig = {
      ...base,
      excludedColumns: [...new Set([...base.excludedColumns, column])],
    };
    this.isRetrainFormOpen = true;
    this._notificationService.showNotification(
      `Configuración preparada sin «${column}». Revísala y pulsa Entrenar.`,
      'Cerrar',
      5000,
    );
    this._refreshViewAfterCurrentCheck();
  }

  closeRetrainForm(): void {
    this.isRetrainFormOpen = false;
  }

  startRetrain(): void {
    const projectId = this.trainingProjectId;
    if (!projectId) return;
    this.isStartingRetrain = true;
    this._datasetConfigService
      .startTraining(projectId, this.trainingConfig)
      .pipe(
        finalize(() => {
          this.isStartingRetrain = false;
          this._refreshViewAfterCurrentCheck();
        }),
      )
      .subscribe({
        next: (result) => {
          this.isRetrainFormOpen = false;
          this.metricsData = null;
          this.featureImportanceData = null;
          this.trainingErrorMessage = null;
          this._followTraining(result.projectId, result.experimentId);
        },
        error: (error) => this._notifyError(error, 'No se pudo iniciar el entrenamiento.'),
      });
  }

  private _followTraining(projectId: number, experimentId: number): void {
    this.trainingProjectId = projectId;
    this.trainingExperimentId = experimentId;
    this.trainingStatus = 'pending';
    this.trainingProgress = null;
    this._setAddress(projectId);
    this._monitor.refresh();
    this._pollTrainingStatus(projectId);
    this._refreshViewAfterCurrentCheck();
  }

  private _resetFormState(): void {
    this._stopPolling$.next();
    this.isReconnecting = false;
    this.isLoadingColumns = false;
    this.userFile = null;
    this.testFile = null;
    this.problemType = 'classification';
    this.datasetSource = 'file';
    this.openmlTaskId = '';
    this.datasetName = '';
    this.datasetScope = '';
    this.datasetCriticality = '';
    this.datasetPath = '';
    this.testDatasetPath = null;
    this.missingInTestFile = [];
    this.datasetDescription = null;
    this.detectedColumns = [];
    this.selectedTarget = null;
    this.selectedTimeColumn = null;
    this.selectedIdColumns = [];
    this.currentStep = 1;
    this.trainingProjectId = null;
    this.trainingStatus = null;
    this.trainingProblemType = null;
    this.trainingErrorMessage = null;
    this.metricsData = null;
    this.featureImportanceData = null;
    this.isLoadingTrainingResults = false;
    this.trainingConfig = { ...DEFAULT_TRAINING_CONFIG };
    this.trainingExperimentId = null;
    this.trainingProgress = null;
    this.isRetrainFormOpen = false;
    this.activeExperiment = null;
    this._updateDisplayedColumns();
    this._refreshViewAfterCurrentCheck();
  }

  private _pollTrainingStatus(projectId: number): void {
    this._stopPolling$.next();
    timer(0, this._trainingPollIntervalMs)
      .pipe(
        switchMap(() => this._datasetConfigService.getTrainingStatus(projectId)),
        // If the server dies (usually out of memory) Docker restarts it: wait
        // for it instead of reporting the training as unreachable.
        retryWhileServerRestarts(() => {
          this.isReconnecting = true;
          this._refreshViewAfterCurrentCheck();
        }),
        takeUntil(this._stopPolling$),
        takeUntil(this._destroy$),
        takeWhile((status) => this._isTrainingPending(status.status), true),
      )
      .subscribe({
        next: (status) => {
          this.isReconnecting = false;
          this._handleTrainingStatus(status);
        },
        error: (err) => {
          this.isReconnecting = false;
          // The session expired, not the training: the interceptor asks the user
          // to sign in again and this page picks the training up afterwards.
          if (err instanceof HttpErrorResponse && err.status === 401) return;
          console.error('Error consultando el estado del entrenamiento:', err);
          this.trainingErrorMessage = 'No se pudo consultar el estado del entrenamiento.';
          this.trainingStatus = 'failed';
          this._refreshViewAfterCurrentCheck();
        },
      });
  }

  private _handleTrainingStatus(status: TrainingStatus): void {
    this.trainingStatus = status.status;
    this.trainingProjectId = status.projectId;
    this.trainingExperimentId = status.experimentId ?? this.trainingExperimentId;
    this.trainingProgress = status.progress;

    if (!this._isTrainingPending(status.status)) {
      this.experimentsRefreshKey++;
      this._monitor.refresh();
    }

    if (status.problemType) {
      this.trainingProblemType = this._normalizeProblemType(status.problemType);
    }

    if (status.status === 'ready') {
      this._loadTrainingResults(status.projectId);
      return;
    }

    if (status.status === 'failed') {
      this.trainingErrorMessage =
        status.errorMessage ??
        'El entrenamiento ha fallado. Comprueba los datos y la configuración.';
    }

    this._refreshViewAfterCurrentCheck();
  }

  private _loadTrainingResults(projectId: number): void {
    this.isLoadingTrainingResults = true;
    this.trainingErrorMessage = null;
    this._refreshViewAfterCurrentCheck();

    forkJoin({
      metrics: this._metricsService.getMetrics(projectId),
      importance: this._metricsService
        .getFeatureImportance(projectId)
        .pipe(catchError(() => of({} as Record<string, number>))),
      experiment: this._experimentsService.getActive(projectId).pipe(catchError(() => of(null))),
    })
      .pipe(takeUntil(this._stopPolling$), takeUntil(this._destroy$))
      .subscribe({
        next: ({ metrics, importance, experiment }) => {
          this.activeExperiment = experiment;
          this.metricsData = metrics;
          this.featureImportanceData =
            importance && Object.keys(importance).length > 0 ? importance : null;
          this.isLoadingTrainingResults = false;
          this._refreshViewAfterCurrentCheck();
        },
        error: (err) => {
          console.error('Error cargando métricas del entrenamiento:', err);
          this.trainingErrorMessage =
            'El modelo está listo, pero no se pudieron cargar sus métricas.';
          this.isLoadingTrainingResults = false;
          this._refreshViewAfterCurrentCheck();
        },
      });
  }

  private _isTrainingPending(status: string): boolean {
    return status === 'pending' || status === 'training';
  }

  private _normalizeProblemType(problemType: string | null): string | null {
    // "classification" is the user's choice; the backend resolves it to binary or multiclass.
    if (!problemType || problemType === 'classification') {
      return null;
    }

    return problemType;
  }

  private _buildColumns(
    columnNames: string[],
    descriptionByName = new Map<string, string>(),
    targetColumnName: string | null = null,
  ): ColumnDefinition[] {
    return columnNames.map((name) => ({
      columnName: name,
      userDescription: descriptionByName.get(name) ?? '',
      isTarget: name === targetColumnName,
      isTimeColumn: false,
      isIdColumn: false,
    }));
  }

  private _loadTestDatasetIfNeeded(): void {
    if (this.datasetSource !== 'two_files' || !this.testFile) {
      this._goToSecondStep();
      return;
    }

    this._datasetConfigService.sendDataset(this.testFile).subscribe({
      next: (testResponse) => {
        this.testDatasetPath = testResponse.datasetPath;
        this.missingInTestFile = missingTestColumns(
          this.detectedColumns.map((c) => c.columnName),
          testResponse.columnNames,
        );
        this._goToSecondStep();
      },
      error: (error) => {
        console.error('Error al enviar el dataset de test:', error);
        this._stopLoadingColumns();
        this._notifyError(error, 'No se pudo subir el dataset de test.');
      },
    });
  }

  private _notifyError(error: unknown, fallback: string): void {
    this._notificationService.showNotification(apiErrorMessage(error, fallback), 'Cerrar', 5000);
  }

  private _stopLoadingColumns(): void {
    this.isLoadingColumns = false;
    this._refreshViewAfterCurrentCheck();
  }

  private _goToSecondStep(): void {
    this.isLoadingColumns = false;
    this.currentStep = 2;
    // Exclusions only make sense for the columns of the dataset just loaded.
    const names = new Set(this.detectedColumns.map((c) => c.columnName));
    this.trainingConfig = {
      ...this.trainingConfig,
      excludedColumns: this.trainingConfig.excludedColumns.filter((c) => names.has(c)),
    };
    this.dataQualityReport = null;
    this._dataQuality$.next();
    this._refreshViewAfterCurrentCheck();
  }

  private _refreshViewAfterCurrentCheck(): void {
    setTimeout(() => this._cdr.markForCheck());
  }

  private _clearColumnSelection(): void {
    this.detectedColumns = [];
    this._clearSelectedColumnRoles();
  }

  private _clearSelectedColumnRoles(): void {
    this.selectedTarget = null;
    this._clearTimeSeriesSelection();
  }

  private _clearTimeSeriesSelection(): void {
    this.selectedTimeColumn = null;
    this.selectedIdColumns = [];
    this.detectedColumns.forEach((col) => {
      col.isTimeColumn = false;
      col.isIdColumn = false;
    });
  }

  private _buildProjectConfiguration(): ProjectConfiguration {
    return {
      name: this.datasetName,
      scope: this.datasetScope,
      criticality: this.datasetCriticality,
      problemType: this.problemType,
      filePath: this.datasetPath,
      testFilePath: this.testDatasetPath,
      openmlTaskId: this.isOpenML ? Number(this.openmlTaskId) : null,
      datasetDescription: this.isOpenML ? this.datasetDescription : null,
      columns: this.detectedColumns,
    };
  }
}
