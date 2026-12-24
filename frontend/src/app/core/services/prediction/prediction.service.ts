import { inject, Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import {
  BestModelResponse,
  BestModelResponseDTO,
  BatchPredictionResponse,
  BatchPredictionResponseDTO,
  InputField,
  InputSchemaDTO,
  PredictionModel,
  PredictionModelDTO,
  ShapCost,
  ShapCostDTO,
  ShapData,
  ShapDataDTO,
  SinglePrediction,
  SinglePredictionDTO,
} from '../../interfaces/prediction.interface';
import { PredictionMapper } from '../../../pages/prediction/prediction.mapper';
import {
  DataColumnDefinition,
  DataColumnDefinitionDTO,
} from '../../interfaces/column-def.interface';

@Injectable({
  providedIn: 'root',
})
export class PredictionService {
  private _baseUrl = environment.apiUrl;
  private _http: HttpClient = inject(HttpClient);

  getReadyModels(): Observable<PredictionModel[]> {
    return this._http
      .get<PredictionModelDTO[]>(`${this._baseUrl}/datasets/ready-models`)
      .pipe(map((dtoList) => PredictionMapper.toPredictionModelDomainList(dtoList)));
  }

  predictBatch(projectId: number, file: File): Observable<BatchPredictionResponse> {
    const formData = new FormData();
    formData.append('file', file);

    return this._http
      .post<BatchPredictionResponseDTO>(
        `${this._baseUrl}/datasets/${projectId}/predict-batch`,
        formData,
      )
      .pipe(map((dto) => PredictionMapper.toBatchPredictionResponseDomain(dto)));
  }

  /** The inputs of the active model, for the "¿Y si…?" form. */
  getInputSchema(projectId: number): Observable<InputField[]> {
    return this._http
      .get<InputSchemaDTO>(`${this._baseUrl}/datasets/${projectId}/input-schema`)
      .pipe(map((dto) => dto.fields));
  }

  predictOne(projectId: number, values: Record<string, unknown>): Observable<SinglePrediction> {
    return this._http
      .post<SinglePredictionDTO>(`${this._baseUrl}/datasets/${projectId}/predict-one`, values)
      .pipe(map((dto) => PredictionMapper.toSinglePredictionDomain(dto)));
  }

  getShapExplanation(projectId: number, rowData: Record<string, unknown>): Observable<ShapData> {
    return this._http
      .post<ShapDataDTO>(`${this._baseUrl}/datasets/predict/explain/${projectId}`, rowData)
      .pipe(map((dto) => PredictionMapper.toShapDataDomain(dto)));
  }

  getShapCost(projectId: number): Observable<ShapCost> {
    return this._http
      .get<ShapCostDTO>(`${this._baseUrl}/datasets/predict/explain/${projectId}/cost`)
      .pipe(
        map((dto) => ({
          estimatedSeconds: dto.estimated_seconds,
          slow: dto.slow,
          reasons: dto.reasons,
        })),
      );
  }

  getDataDictionary(projectId: number): Observable<DataColumnDefinition[]> {
    return this._http
      .get<DataColumnDefinitionDTO[]>(
        `${this._baseUrl}/datasets/predict/get-data-dictionary/${projectId}`,
      )
      .pipe(map((dtoList) => PredictionMapper.toDataColumnDefinitionDomain(dtoList)));
  }

  getBestModel(projectId: number): Observable<BestModelResponse> {
    return this._http
      .get<BestModelResponseDTO>(`${this._baseUrl}/datasets/${projectId}/best-model`)
      .pipe(map((dto) => PredictionMapper.toBestModelDomain(dto)));
  }

  downloadOpenmlTest(taskId: number): Observable<Blob> {
    return this._http.get(`${this._baseUrl}/dataset/openml-test`, {
      params: { task_id: taskId },
      responseType: 'blob',
    });
  }
}
