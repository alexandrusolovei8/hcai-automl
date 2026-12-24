import { inject, Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { DatasetConfigColumnsAndPathMapper } from '../../../pages/dataset-config/data-set-config-columns-and-path.mapper';
import { OpenMLColumnsMapper } from '../../../pages/dataset-config/openml-columns.mapper';
import { ProjectMapper } from '../../../pages/dataset-config/project.mapper';
import { map } from 'rxjs';
import {
  DatasetConfigAnalysis,
  DatasetConfigAnalysisDTO,
  OpenMLColumnsAnalysis,
  OpenMLColumnsDTO,
  ProjectConfigResponseDTO,
  ProjectConfiguration,
  SaveConfigResult,
  TrainingResult,
  TrainingStartResponseDTO,
  TrainingStatus,
  TrainingStatusResponseDTO,
} from '../../interfaces/dataset-config.interface';
import { Observable } from 'rxjs';
import { TrainingConfig } from '../../interfaces/experiment.interface';
import {
  LoadedSample,
  LoadedSampleDTO,
  SampleDataset,
} from '../../interfaces/sample-dataset.interface';
import { ExperimentMapper } from '../experiments/experiment.mapper';

@Injectable({
  providedIn: 'root',
})
export class DatasetConfigService {
  private _baseUrl = environment.apiUrl;
  private _http: HttpClient = inject(HttpClient);

  sendDataset(file: File): Observable<DatasetConfigAnalysis> {
    const formData = new FormData();
    formData.append('file', file);
    return this._http
      .post<DatasetConfigAnalysisDTO>(`${this._baseUrl}/dataset/get-columns`, formData)
      .pipe(map((dto) => DatasetConfigColumnsAndPathMapper.mapToDomain(dto)));
  }

  getOpenMLColumns(taskId: number): Observable<OpenMLColumnsAnalysis> {
    return this._http
      .get<OpenMLColumnsDTO>(`${this._baseUrl}/dataset/get-columns-openml`, {
        params: { task_id: taskId },
      })
      .pipe(map((dto) => OpenMLColumnsMapper.mapToDomain(dto)));
  }

  getSamples(): Observable<SampleDataset[]> {
    return this._http.get<SampleDataset[]>(`${this._baseUrl}/dataset/samples`);
  }

  /** Copies a bundled example to the user's files; returns the form filled in. */
  loadSample(key: string): Observable<LoadedSample> {
    return this._http
      .post<LoadedSampleDTO>(`${this._baseUrl}/dataset/samples/${key}/load`, {})
      .pipe(map((dto) => ProjectMapper.toLoadedSample(dto)));
  }

  saveDatasetConfiguration(configData: ProjectConfiguration): Observable<SaveConfigResult> {
    const payloadDTO = ProjectMapper.toProjectCreateDTO(configData);

    return this._http
      .post<ProjectConfigResponseDTO>(`${this._baseUrl}/dataset/save-configuration`, payloadDTO)
      .pipe(map((dto) => ProjectMapper.toSaveConfigResultDomain(dto)));
  }

  startTraining(projectId: number, config?: TrainingConfig): Observable<TrainingResult> {
    const body = config ? ExperimentMapper.toConfigDTO(config) : {};
    return this._http
      .post<TrainingStartResponseDTO>(`${this._baseUrl}/dataset/${projectId}/train`, body)
      .pipe(map((dto) => ProjectMapper.toTrainingResultDomain(dto)));
  }

  getTrainingStatus(projectId: number): Observable<TrainingStatus> {
    return this._http
      .get<TrainingStatusResponseDTO>(`${this._baseUrl}/dataset/${projectId}/status`)
      .pipe(
        map((dto) => ({
          projectId: dto.project_id,
          experimentId: dto.experiment_id ?? null,
          status: dto.status,
          problemType: dto.problem_type ?? null,
          errorMessage: dto.error_message ?? null,
          progress: ExperimentMapper.toProgressDomain(dto.progress),
        })),
      );
  }
}
