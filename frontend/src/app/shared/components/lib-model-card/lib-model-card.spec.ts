import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ExperimentDetail } from '../../../core/interfaces/experiment.interface';
import { DEFAULT_TRAINING_CONFIG } from '../../../core/services/experiments/experiment.mapper';
import { ExperimentsService } from '../../../core/services/experiments/experiments.service';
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
  const groups = vi.fn();

  const render = (inputs: Record<string, unknown>) => {
    fixture = TestBed.createComponent(LibModelCard);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibModelCard],
      providers: [{ provide: ExperimentsService, useValue: { groups } }],
    }).compileComponents();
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

  it('exports the card as Markdown with the analysis of the sensitive columns', async () => {
    const saved: Blob[] = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      saved.push(blob as Blob);
      return 'blob:card';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    groups.mockImplementation((_project: number, _experiment: number, column?: string) =>
      of({
        available: ['sexo'],
        suggested: ['sexo'],
        highCriticality: false,
        report: column
          ? {
              column,
              metric: 'accuracy',
              higherIsBetter: true,
              positiveClass: null,
              groups: [],
              demographicParityDifference: null,
              equalOpportunityDifference: null,
            }
          : null,
      }),
    );

    render({ experiment: detail(), projectName: 'Churn' })
      .querySelector<HTMLButtonElement>('.export')!
      .click();

    expect(groups).toHaveBeenCalledWith(5, 7, 'sexo');
    expect(click).toHaveBeenCalledTimes(1);
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(saved[0]);
    });
    expect(text).toContain('# Ficha del modelo: Churn');
    expect(text).toContain('### Por «sexo»');
    vi.restoreAllMocks();
  });
});
