import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import { MetricsService } from '../../core/services/prediction/metrics.service';
import { PredictionService } from '../../core/services/prediction/prediction.service';
import { Prediction } from './prediction';
import { AuthService } from '../../core/services/auth/auth.service';

describe('Prediction', () => {
  let component: Prediction;
  let fixture: ComponentFixture<Prediction>;
  let predictionService: {
    getReadyModels: ReturnType<typeof vi.fn>;
    getBestModel: ReturnType<typeof vi.fn>;
    getDataDictionary: ReturnType<typeof vi.fn>;
    predictBatch: ReturnType<typeof vi.fn>;
    downloadOpenmlTest: ReturnType<typeof vi.fn>;
    getShapExplanation: ReturnType<typeof vi.fn>;
    getInputSchema: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    localStorage.clear();
    predictionService = {
      getReadyModels: vi.fn().mockReturnValue(of([])),
      getBestModel: vi.fn().mockReturnValue(of({ bestModel: null })),
      getDataDictionary: vi.fn().mockReturnValue(of([])),
      predictBatch: vi.fn(),
      downloadOpenmlTest: vi.fn(),
      getShapExplanation: vi.fn(),
      getInputSchema: vi.fn().mockReturnValue(of([])),
    };

    await TestBed.configureTestingModule({
      imports: [Prediction],
      providers: [
        provideRouter([]),
        {
          provide: PredictionService,
          useValue: predictionService,
        },
        {
          provide: MetricsService,
          useValue: {
            getMetrics: vi.fn().mockReturnValue(of({})),
            getFeatureImportance: vi.fn().mockReturnValue(of({})),
          },
        },
        {
          provide: AuthService,
          useValue: {
            getUserExpLevel: vi.fn().mockReturnValue('Alto'),
            logout: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Prediction);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should ignore stale best model responses after selecting another model', () => {
    const firstBestModelResponse = new Subject<{ bestModel: string | null }>();
    const secondBestModelResponse = new Subject<{ bestModel: string | null }>();

    predictionService.getBestModel.mockImplementation((projectId: number) => {
      return projectId === 1
        ? firstBestModelResponse.asObservable()
        : secondBestModelResponse.asObservable();
    });

    fixture.detectChanges();

    component.form.patchValue({ selectedProjectId: 1 });
    component.form.patchValue({ selectedProjectId: 2 });

    firstBestModelResponse.next({ bestModel: 'Modelo antiguo' });
    expect(component.bestModelName).toBeNull();

    secondBestModelResponse.next({ bestModel: 'Modelo actual' });
    expect(component.bestModelName).toBe('Modelo actual');
  });

  const model = (id: number) => ({
    id,
    name: `Modelo ${id}`,
    status: 'trained',
    criticality: 'baja',
    problemType: 'binary',
    datasetAttributes: [],
  });

  const create = () => {
    fixture = TestBed.createComponent(Prediction);
    component = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('invites to train, or to try an example, when there are no models', () => {
    const hrefs = Array.from(create().querySelectorAll('.empty-state a'), (a) =>
      a.getAttribute('href'),
    );
    expect(hrefs).toEqual(['/entrenamiento', '/entrenamiento?ejemplo=riesgo_crediticio']);
  });

  it('offers to try again when the models cannot be loaded', () => {
    predictionService.getReadyModels.mockReturnValueOnce(throwError(() => new Error('down')));
    const host = create();
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    host.querySelector<HTMLButtonElement>('.empty-state button')!.click();
    expect(component.modelsError).toBeNull();
  });

  it('selects the only model and opens the simulator with the metrics in view', () => {
    predictionService.getReadyModels.mockReturnValue(of([model(3)]));
    const host = create();
    expect(component.selectedProjectId).toBe(3);
    expect(host.querySelector('lib-what-if')).not.toBeNull();
    expect(host.querySelector('.model-metrics-toggle')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('forgets a stored project that no longer exists', () => {
    localStorage.setItem('selectedProjectId', '99');
    predictionService.getReadyModels.mockReturnValue(of([model(1), model(2)]));
    create();
    expect(component.selectedProjectId).toBeNull();
    expect(localStorage.getItem('selectedProjectId')).toBeNull();
  });

  it('shows the message of the server when a file cannot be predicted', () => {
    predictionService.getReadyModels.mockReturnValue(of([model(3)]));
    create();
    predictionService.predictBatch.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 400, error: { detail: 'Falta la columna «edad».' } }),
      ),
    );
    component.onFileSelected(new File(['a'], 'casos.csv'));
    component.makeBatchPrediction();
    expect(component.isPredicting).toBe(false);
    expect(component.predictionErrorMessage).toBe('Falta la columna «edad».');
  });

  it('drops a prediction in flight when another model is chosen', () => {
    predictionService.getReadyModels.mockReturnValue(of([model(1), model(2)]));
    create();
    const response = new Subject<never>();
    predictionService.predictBatch.mockReturnValue(response);
    component.form.patchValue({ selectedProjectId: 1 });
    component.onFileSelected(new File(['a'], 'casos.csv'));
    component.makeBatchPrediction();
    expect(component.isPredicting).toBe(true);
    component.form.patchValue({ selectedProjectId: 2 });
    expect(component.isPredicting).toBe(false);
    expect(response.observed).toBe(false);
  });
});
