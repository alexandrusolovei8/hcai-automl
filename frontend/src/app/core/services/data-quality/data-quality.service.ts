import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  DataQualityReport,
  DataQualityReportDTO,
  DataQualityRequest,
} from '../../interfaces/data-quality.interface';

export function toDataQualityReport(dto: DataQualityReportDTO): DataQualityReport {
  return {
    rows: dto.rows,
    sampledRows: dto.sampled_rows ?? null,
    columns: dto.columns.map((c) => ({
      name: c.name,
      kind: c.kind,
      nulls: c.nulls,
      nullFraction: c.null_fraction,
      unique: c.unique,
    })),
    warnings: dto.warnings,
    tooSmall: dto.too_small,
  };
}

@Injectable({ providedIn: 'root' })
export class DataQualityService {
  private readonly _http = inject(HttpClient);
  private readonly _url = `${environment.apiUrl}/dataset/data-quality`;

  check(request: DataQualityRequest): Observable<DataQualityReport> {
    return this._http
      .post<DataQualityReportDTO>(this._url, {
        file_path: request.filePath,
        openml_task_id: request.openmlTaskId,
        target: request.target,
        problem_type: request.problemType,
        skip_columns: request.skipColumns,
      })
      .pipe(map(toDataQualityReport));
  }
}
