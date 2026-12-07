import { ChangeDetectorRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { AuthService } from '../../core/services/auth/auth.service';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { DatasetConfigService } from '../../core/services/dataset-config/dataset-config.service';
import { MetricsService } from '../../core/services/prediction/metrics.service';
import { DatasetConfigDirective } from './dataset-config.directive';
import { ColumnDefinition } from '../../core/interfaces/column-def.interface';
import { NotificationService } from '../../core/services/notification.service';
import {
  catchError,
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
import { LibGlossaryLegend } from '../../shared/components/lib-glossary-legend/lib-glossary-legend';
import { LibPageHeader } from '../../shared/components/lib-page-header/lib-page-header';
import { LibPageCard } from '../../shared/components/lib-page-card/lib-page-card';
import { LibDatasetSourceCard } from './components/lib-dataset-source-card/lib-dataset-source-card';
import { LibDatasetColumnsStep } from './components/lib-dataset-columns-step/lib-dataset-columns-step';
import { LibDatasetMetadataCard } from './components/lib-dataset-metadata-card/lib-dataset-metadata-card';
import { LibStepActions } from './components/lib-step-actions/lib-step-actions';
import { LibPredictionMetrics } from '../prediction/components/lib-prediction-metrics/lib-prediction-metrics';

@Component({
  selector: 'app-dataset-config',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    LibGlossaryLegend,
    LibPageHeader,
    LibPageCard,
    LibDatasetSourceCard,
    LibDatasetColumnsStep,
    LibDatasetMetadataCard,
    LibStepActions,
    LibPredictionMetrics,
  ],
  templateUrl: './dataset-config.html',
  styleUrl: './dataset-config.scss',
})
export class DatasetConfig extends DatasetConfigDirective implements OnInit, OnDestroy {
  private readonly _trainingPollIntervalMs = 3000;

  private _authService = inject(AuthService);
  private _datasetConfigService = inject(DatasetConfigService);
  private _metricsService = inject(MetricsService);
  private _notificationService = inject(NotificationService);
  private _cdr = inject(ChangeDetectorRef);
  private _destroy$ = new Subject<void>();

  userName: string | null = null;
  userFile: File | null = null;
  testFile: File | null = null;
  problemType = 'classification';
  datasetSource: DatasetSourceType = 'file';
  openmlTaskId = '';
  datasetName = '';
  datasetScope = '';
  datasetCriticality = '';
  datasetPath = '';
  testDatasetPath: string | null = null;
  datasetDescription: string | null = null;
  detectedColumns: ColumnDefinition[] = [];
  selectedTarget: ColumnDefinition | null = null;
  selectedTimeColumn: ColumnDefinition | null = null;
  selectedIdColumns: ColumnDefinition[] = [];
  currentStep = 1;
  isSaving = false;
  trainingProjectId: number | null = null;
  trainingStatus: string | null = null;
  trainingProblemType: string | null = null;
  trainingErrorMessage: string | null = null;
  metricsData: MetricsResponse | null = null;
  featureImportanceData: Record<string, number> | null = null;
  isLoadingTrainingResults = false;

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

  get trainingStatusTitle(): string {
    switch (this.trainingStatus) {
      case 'ready':
        return 'Entrenamiento finalizado';
      case 'failed':
        return 'El entrenamiento no se pudo completar';
      case 'training':
        return 'Entrenando el modelo';
      default:
        return 'Preparando el entrenamiento';
    }
  }

  get trainingStatusDescription(): string {
    if (this.trainingStatus === 'ready') {
      return 'Estas metricas y graficas se han generado con los datos de entrenamiento y validacion del dataset configurado.';
    }

    if (this.trainingStatus === 'failed') {
      return 'Revisa la configuracion del dataset y vuelve a intentarlo.';
    }

    return 'El proceso puede tardar varios minutos. Mantente en esta pantalla para ver los resultados cuando el modelo este listo.';
  }

  ngOnInit(): void {
    this.userName = localStorage.getItem('userName');
  }

  ngOnDestroy(): void {
    this._destroy$.next();
    this._destroy$.complete();
  }

  logout() {
    this._authService.logout();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onFileSelected(file: any) {
    this.userFile = file;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onTestFileSelected(file: any) {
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
    this.openmlTaskId = '';
    this.datasetDescription = null;
    this._clearColumnSelection();
    this._updateDisplayedColumns();
  }

  getTableColumns() {
    if (!this.userFile) return;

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
      },
    });
  }

  getTableColumnsFromOpenML() {
    const taskId = Number(this.openmlTaskId);
    if (!taskId || Number.isNaN(taskId)) return;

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
        this.selectedTarget = this.detectedColumns.find((col) => col.isTarget) || null;
        this._clearTimeSeriesSelection();
        this._updateDisplayedColumns();
        this._goToSecondStep();
      },
      error: (error) => {
        console.error('Error al leer OpenML:', error);
      },
    });
  }

  onTargetChanged(column: ColumnDefinition) {
    this.selectedTarget = column;
  }

  onTimeColumnChanged(column: ColumnDefinition | null) {
    this.selectedTimeColumn = column;
  }

  onIdColumnChanged(columns: ColumnDefinition[] | null) {
    this.selectedIdColumns = columns || [];
  }

  get canProceedFromStep2(): boolean {
    if (!this.selectedTarget) return false;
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
          this._notificationService.showNotification(
            '¡Dataset configurado con éxito!',
            'Genial',
            3000,
          );
          return this._datasetConfigService.startTraining(response.projectId);
        }),
        finalize(() => {
          this.isSaving = false;
          this._refreshViewAfterCurrentCheck();
        }),
      )
      .subscribe({
        next: (trainingResult) => {
          this._notificationService.showNotification(
            '¡Entrenamiento iniciado en segundo plano!',
            'Genial',
            3000,
          );
          this.trainingProjectId = trainingResult.projectId;
          this.trainingStatus = trainingResult.status;
          this.trainingProblemType = this._normalizeProblemType(this.problemType);
          this.currentStep = 4;
          this._pollTrainingStatus(trainingResult.projectId);
          this._refreshViewAfterCurrentCheck();
        },
        error: (err) => {
          console.error('Error:', err);
          this._notificationService.showNotification(
            'Error al procesar la configuración o el entrenamiento',
            'Cerrar',
            3000,
          );
        },
      });
  }

  resetForNewDataset(): void {
    this._resetFormState();
  }

  private _resetFormState(): void {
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
    this._updateDisplayedColumns();
    this._refreshViewAfterCurrentCheck();
  }

  private _pollTrainingStatus(projectId: number): void {
    timer(0, this._trainingPollIntervalMs)
      .pipe(
        switchMap(() => this._datasetConfigService.getTrainingStatus(projectId)),
        takeUntil(this._destroy$),
        takeWhile((status) => this._isTrainingPending(status.status), true),
      )
      .subscribe({
        next: (status) => this._handleTrainingStatus(status),
        error: (err) => {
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

    if (status.problemType) {
      this.trainingProblemType = this._normalizeProblemType(status.problemType);
    }

    if (status.status === 'ready') {
      this._loadTrainingResults(status.projectId);
      return;
    }

    if (status.status === 'failed') {
      this.trainingErrorMessage =
        'El entrenamiento ha fallado. Comprueba los datos y la configuracion.';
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
    })
      .pipe(takeUntil(this._destroy$))
      .subscribe({
        next: ({ metrics, importance }) => {
          this.metricsData = metrics;
          this.featureImportanceData =
            importance && Object.keys(importance).length > 0 ? importance : null;
          this.isLoadingTrainingResults = false;
          this._refreshViewAfterCurrentCheck();
        },
        error: (err) => {
          console.error('Error cargando metricas del entrenamiento:', err);
          this.trainingErrorMessage =
            'El modelo esta listo, pero no se pudieron cargar sus metricas.';
          this.isLoadingTrainingResults = false;
          this._refreshViewAfterCurrentCheck();
        },
      });
  }

  private _isTrainingPending(status: string): boolean {
    return status === 'pending' || status === 'training';
  }

  private _normalizeProblemType(problemType: string | null): string | null {
    // Classification es la selección inicial del usuario, en el backend se especifica binary o multiclass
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
        this._goToSecondStep();
      },
      error: (error) => {
        console.error('Error al enviar el dataset de test:', error);
      },
    });
  }

  private _goToSecondStep(): void {
    this.currentStep = 2;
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
