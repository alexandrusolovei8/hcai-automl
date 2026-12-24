import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { NotificationService } from '../../core/services/notification.service';
import { DatasetConfig } from './dataset-config';

const api = `${environment.apiUrl}/dataset`;

const column = (column_name: string, is_target = false) => ({
  column_name,
  user_description: '',
  is_target,
  is_time_column: false,
  is_id_column: false,
});

const project = (experiments: number) => ({
  id: 8,
  name: 'Churn',
  status: 'training',
  problem_type: 'binary',
  criticality: 'baja',
  openml_task_id: null,
  active_experiment_id: null,
  experiments,
  ready_experiments: 0,
});

describe('DatasetConfig', () => {
  let component: DatasetConfig;
  let fixture: ComponentFixture<DatasetConfig>;
  let http: HttpTestingController;
  let params: BehaviorSubject<ParamMap>;

  const create = (query: Record<string, string> = {}) => {
    params = new BehaviorSubject(convertToParamMap(query));
    TestBed.configureTestingModule({
      imports: [DatasetConfig],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        { provide: NotificationService, useValue: { showNotification: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(DatasetConfig);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  };

  afterEach(() => localStorage.clear());

  it('starts at the first step with the examples', () => {
    create();
    http.expectOne(`${api}/samples`).flush([]);
    expect(component.currentStep).toBe(1);
  });

  it('fills in the whole form with an example, one click from training', () => {
    create({ ejemplo: 'riesgo_crediticio' });
    http.expectOne(`${api}/samples/riesgo_crediticio/load`).flush({
      key: 'riesgo_crediticio',
      file_path: 'riesgo.csv',
      name: 'Riesgo crediticio',
      scope: 'Banca',
      criticality: 'alta',
      problem_type: 'classification',
      columns: [column('edad'), column('impago', true)],
      time_limit: 60,
    });
    expect(component.currentStep).toBe(3);
    expect(component.datasetPath).toBe('riesgo.csv');
    expect(component.selectedTarget?.columnName).toBe('impago');
    expect(component.trainingConfig.timeLimit).toBe(60);
    expect(component.loadingSampleKey).toBeNull();
  });

  it('goes back to a running training from its address', () => {
    create({ proyecto: '8' });
    http.expectOne(`${api}/projects`).flush([project(1)]);
    http
      .expectOne(`${environment.apiUrl}/datasets/predict/get-data-dictionary/8`)
      .flush([column('impago', true)]);
    expect(component.currentStep).toBe(4);
    expect(component.datasetName).toBe('Churn');
    expect(component.trainingStatus).toBe('pending');
  });

  it('offers to train a project that has no experiments yet', () => {
    create({ proyecto: '8' });
    http.expectOne(`${api}/projects`).flush([project(0)]);
    http.expectOne(`${environment.apiUrl}/datasets/predict/get-data-dictionary/8`).flush([]);
    expect(component.trainingStatus).toBeNull();
    expect(component.isRetrainFormOpen).toBe(true);
  });

  it('does not call a training failed because the session expired', () => {
    create({ proyecto: '8' });
    http.expectOne(`${api}/projects`).flush([project(1)]);
    vi.useFakeTimers();
    http.expectOne(`${environment.apiUrl}/datasets/predict/get-data-dictionary/8`).flush([]);
    vi.advanceTimersByTime(1);
    http
      .expectOne(`${api}/8/status`)
      .flush({ detail: 'No autenticado' }, { status: 401, statusText: 'Unauthorized' });
    vi.useRealTimers();
    expect(component.trainingStatus).not.toBe('failed');
    expect(component.trainingErrorMessage).toBeFalsy();
  });
});
