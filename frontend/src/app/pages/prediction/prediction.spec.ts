import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';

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
    };

    await TestBed.configureTestingModule({
      imports: [Prediction],
      providers: [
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
});
