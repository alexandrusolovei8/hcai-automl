import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { map, Observable } from 'rxjs';
import { MetricsResponse, MetricsResponseDTO } from '../../interfaces/prediction.interface';
import { MetricsMapper } from './metrics.mapper';

@Injectable({
  providedIn: 'root',
})
export class MetricsService {
  private _baseUrl = environment.apiUrl;
  private _http: HttpClient = inject(HttpClient);

  getMetrics(projectId: number): Observable<MetricsResponse> {
    return this._http
      .get<MetricsResponseDTO>(`${this._baseUrl}/datasets/${projectId}/metrics`)
      .pipe(map((dto) => MetricsMapper.toMetricsDomain(dto)));
  }

  getFeatureImportance(projectId: number): Observable<Record<string, number>> {
    return this._http.get<Record<string, number>>(
      `${this._baseUrl}/datasets/${projectId}/feature-importance`,
    );
  }
}
