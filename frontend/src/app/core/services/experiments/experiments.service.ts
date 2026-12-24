import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, of, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ActiveTraining,
  ActiveTrainingDTO,
  ExperimentDetail,
  ExperimentDetailDTO,
  ExperimentSummary,
  ExperimentSummaryDTO,
  ProjectOverview,
  ProjectOverviewDTO,
  TrainingOptions,
  TrainingOptionsDTO,
} from '../../interfaces/experiment.interface';
import { ExperimentMapper } from './experiment.mapper';
import { GroupAnalysis, GroupAnalysisDTO } from '../../interfaces/fairness.interface';
import { toGroupAnalysis } from '../../utils/fairness';

@Injectable({
  providedIn: 'root',
})
export class ExperimentsService {
  private _baseUrl = `${environment.apiUrl}/dataset`;
  private _http: HttpClient = inject(HttpClient);

  getTrainingOptions(): Observable<TrainingOptions> {
    return this._http
      .get<TrainingOptionsDTO>(`${this._baseUrl}/training-options`)
      .pipe(map((dto) => ExperimentMapper.toOptionsDomain(dto)));
  }

  listProjects(): Observable<ProjectOverview[]> {
    return this._http
      .get<ProjectOverviewDTO[]>(`${this._baseUrl}/projects`)
      .pipe(map((dtos) => dtos.map((dto) => ExperimentMapper.toProjectOverview(dto))));
  }

  /** Trainings queued or running now, in any project of the user. */
  activeTrainings(): Observable<ActiveTraining[]> {
    return this._http.get<ActiveTrainingDTO[]>(`${this._baseUrl}/active-trainings`).pipe(
      map((dtos) =>
        dtos.map((dto) => ({
          projectId: dto.project_id,
          projectName: dto.project_name,
          experimentId: dto.experiment_id,
        })),
      ),
    );
  }

  /** Delete a project with its experiments, models and uploaded files. */
  deleteProject(projectId: number): Observable<void> {
    return this._http.delete<void>(`${this._baseUrl}/${projectId}`);
  }

  /** Detail of the experiment that currently answers predictions, or null. */
  getActive(projectId: number): Observable<ExperimentDetail | null> {
    return this.list(projectId).pipe(
      map((experiments) => experiments.find((e) => e.isActive) ?? null),
      switchMap((active) => (active ? this.get(projectId, active.id) : of(null))),
    );
  }

  list(projectId: number): Observable<ExperimentSummary[]> {
    return this._http
      .get<ExperimentSummaryDTO[]>(`${this._baseUrl}/${projectId}/experiments`)
      .pipe(map((dtos) => dtos.map((dto) => ExperimentMapper.toSummaryDomain(dto))));
  }

  get(projectId: number, experimentId: number): Observable<ExperimentDetail> {
    return this._http
      .get<ExperimentDetailDTO>(`${this._baseUrl}/${projectId}/experiments/${experimentId}`)
      .pipe(map((dto) => ExperimentMapper.toDetailDomain(dto)));
  }

  /** Columns to group the test results by, and the report for `column` if given. */
  groups(projectId: number, experimentId: number, column?: string): Observable<GroupAnalysis> {
    const params: Record<string, string> = column ? { column } : {};
    return this._http
      .get<GroupAnalysisDTO>(`${this._baseUrl}/${projectId}/experiments/${experimentId}/groups`, {
        params,
      })
      .pipe(map(toGroupAnalysis));
  }

  activate(projectId: number, experimentId: number): Observable<ExperimentSummary> {
    return this._http
      .post<ExperimentSummaryDTO>(
        `${this._baseUrl}/${projectId}/experiments/${experimentId}/activate`,
        {},
      )
      .pipe(map((dto) => ExperimentMapper.toSummaryDomain(dto)));
  }

  cancel(projectId: number, experimentId: number): Observable<ExperimentSummary> {
    return this._http
      .post<ExperimentSummaryDTO>(
        `${this._baseUrl}/${projectId}/experiments/${experimentId}/cancel`,
        {},
      )
      .pipe(map((dto) => ExperimentMapper.toSummaryDomain(dto)));
  }

  delete(projectId: number, experimentId: number): Observable<void> {
    return this._http.delete<void>(`${this._baseUrl}/${projectId}/experiments/${experimentId}`);
  }
}
