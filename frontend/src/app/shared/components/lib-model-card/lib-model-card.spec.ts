import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ExperimentDetail } from '../../../core/interfaces/experiment.interface';
import { DEFAULT_TRAINING_CONFIG } from '../../../core/services/experiments/experiment.mapper';
import { LibModelCard } from './lib-model-card';

const detail = (changes: Partial<ExperimentDetail> = {}): ExperimentDetail => ({
  id: 7,
  projectId: 5,
  status: 'ready',
  config: DEFAULT_TRAINING_CONFIG,
  problemType: 'binary',
  bestModel: 'WeightedEnsemble_L2',
  mainMetric: { metric: 'roc_auc', value: 0.912, higher_is_better: true },
  errorMessage: null,
  createdAt: new Date('2026-12-02T10:00:00Z'),
  fitSeconds: 75,
  isActive: true,
  metrics: null,
  leaderboard: [],
  featureImportance: {},
  predictionSeconds: 0.5,
  ...changes,
});

describe('LibModelCard', () => {
  let fixture: ComponentFixture<LibModelCard>;

  const render = (inputs: Record<string, unknown>) => {
    fixture = TestBed.createComponent(LibModelCard);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LibModelCard] }).compileComponents();
  });

  it('describes the model in plain words for every user, marked as AI output', () => {
    const text = render({ experiment: detail(), projectName: 'Churn' }).textContent ?? '';
    expect(text).toContain('Ficha del modelo');
    expect(text).toContain('Generado por IA');
    expect(text).toContain('Churn');
    expect(text).toContain('Tus datos');
    expect(text).toContain('Combinación de varios modelos');
    expect(text).toContain('1 min 15 s');
    expect(text).toContain('AUC ROC');
  });

  it('shows the OpenML source and, for experts, the raw model name', () => {
    const element = render({
      experiment: detail(),
      projectName: 'credit-g',
      openmlTaskId: 31,
      isExpertUser: true,
    });
    expect(element.textContent).toContain('OpenML');
    expect(element.querySelector('code')?.textContent).toContain('WeightedEnsemble_L2');
  });

  it('keeps the raw model name away from basic users', () => {
    expect(render({ experiment: detail() }).querySelector('code')).toBeNull();
  });
});
