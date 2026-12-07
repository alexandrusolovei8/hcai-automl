import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { map, Observable } from 'rxjs';
import { GlossaryTerms, GlossaryTermsDTO } from '../../interfaces/glossary.interface';
import { GlossaryMapper } from '../../../shared/components/lib-glossary-legend/glossary.mapper';

@Injectable({
  providedIn: 'root',
})
export class GlossaryService {
  private _baseUrl = environment.apiUrl;
  private _http: HttpClient = inject(HttpClient);

  getGlossary(expertLevel: string): Observable<GlossaryTerms[]> {
    const params = new HttpParams().set('expert_level', expertLevel);

    return this._http
      .get<GlossaryTermsDTO[]>(this._baseUrl + '/glossary', { params })
      .pipe(map((dtoList) => GlossaryMapper.toGlossaryTermsDomainList(dtoList)));
  }
}
