import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiToken, ApiTokenCreatedDTO, ApiTokenDTO } from '../../interfaces/api-token.interface';

export const toApiToken = (dto: ApiTokenDTO): ApiToken => ({
  id: dto.id,
  name: dto.name,
  prefix: dto.prefix,
  createdAt: new Date(dto.created_at),
  lastUsedAt: dto.last_used_at ? new Date(dto.last_used_at) : null,
});

/** Personal tokens for the MCP server and scripts (managed from the browser session only). */
@Injectable({ providedIn: 'root' })
export class ApiTokensService {
  private readonly _http = inject(HttpClient);
  private readonly _url = `${environment.apiUrl}/auth/tokens`;

  list(): Observable<ApiToken[]> {
    return this._http.get<ApiTokenDTO[]>(this._url).pipe(map((dtos) => dtos.map(toApiToken)));
  }

  /** The secret comes back only here; the server keeps just its hash. */
  create(name: string): Observable<{ token: ApiToken; secret: string }> {
    return this._http
      .post<ApiTokenCreatedDTO>(this._url, { name })
      .pipe(map((dto) => ({ token: toApiToken(dto), secret: dto.token })));
  }

  revoke(id: number): Observable<void> {
    return this._http.delete<void>(`${this._url}/${id}`);
  }
}
