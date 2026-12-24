import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SinglePrediction } from '../../interfaces/prediction.interface';
import { PredictionService } from './prediction.service';

describe('PredictionService', () => {
  let service: PredictionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PredictionService);
    http = TestBed.inject(HttpTestingController);
  });

  it('sends one case and fills in what the server leaves out', () => {
    let result: SinglePrediction | undefined;
    service.predictOne(4, { edad: 30 }).subscribe((r) => (result = r));
    const request = http.expectOne(`${environment.apiUrl}/datasets/4/predict-one`);
    expect(request.request.body).toEqual({ edad: 30 });
    request.flush({ row_id: 0, prediction: 'sí', original_data: { edad: 30 } });
    expect(result).toMatchObject({ prediction: 'sí', probabilities: null, outOfRange: [] });
  });

  it('reads the inputs of the model', () => {
    let names: string[] = [];
    service.getInputSchema(4).subscribe((fields) => (names = fields.map((f) => f.name)));
    http
      .expectOne(`${environment.apiUrl}/datasets/4/input-schema`)
      .flush({ project_id: 4, fields: [{ name: 'edad' }] });
    expect(names).toEqual(['edad']);
  });
});
