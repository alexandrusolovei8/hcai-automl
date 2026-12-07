import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import {
  ExperimentDetail,
  ExperimentSummary,
  ProjectOverview,
} from '../../core/interfaces/experiment.interface';
import { DEFAULT_TRAINING_CONFIG } from '../../core/services/experiments/experiment.mapper';
import { ExperimentsService } from '../../core/services/experiments/experiments.service';
import { Experiments } from './experiments';

const project: ProjectOverview = {
  id: 5,
  name: 'Churn',
  status: 'trained',
  problemType: 'binary',
  criticality: null,
  openmlTaskId: null,
  activeExperimentId: 2,
  experiments: 4,
  readyExperiments: 3,
};

const summary = (id: number, auc: number, day: number): ExperimentSummary => ({
  id,
  projectId: 5,
  status: 'ready',
  config: DEFAULT_TRAINING_CONFIG,
  problemType: 'binary',
  bestModel: 'LightGBM',
  mainMetric: { metric: 'roc_auc', value: auc, higher_is_better: true },
  errorMessage: null,
  createdAt: new Date(2026, 11, day),
  fitSeconds: 60,
  isActive: id === 2,
});

const toDetail = (s: ExperimentSummary): ExperimentDetail => ({
  ...s,
  metrics: {
    rocAuc: s.mainMetric!.value,
    accuracy: 0.8,
    rocCurve: { fpr: [0, 0.5, 1], tpr: [0, 0.8, 1] },
    confusionMatrix: [
      [5, 1],
      [2, 4],
    ],
    classNames: ['no', 'sí'],
  },
  leaderboard: [],
  featureImportance: { edad: s.id / 10 },
  predictionSeconds: 0.1,
});

const RUNS = [
  summary(1, 0.85, 1),
  summary(2, 0.9, 2),
  summary(3, 0.88, 3),
  { ...summary(4, 0, 4), status: 'failed' as const, mainMetric: null },
];

describe('Experiments page', () => {
  let fixture: ComponentFixture<Experiments>;
  let component: Experiments;
  const service = { listProjects: vi.fn(), list: vi.fn(), get: vi.fn(), groups: vi.fn() };

  beforeEach(async () => {
    service.listProjects.mockReturnValue(of([project]));
    service.list.mockReturnValue(of(RUNS));
    service.get.mockImplementation((_: number, id: number) =>
      of(toDetail(RUNS.find((r) => r.id === id)!)),
    );
    service.groups.mockImplementation((_: number, id: number, column?: string) =>
      of({
        available: id === 1 ? ['region'] : ['region', 'sexo'],
        suggested: ['sexo'],
        highCriticality: false,
        report: column
          ? {
              column,
              metric: 'accuracy',
              higherIsBetter: true,
              positiveClass: 'sí',
              demographicParityDifference: id === 2 ? 0.25 : 0.05,
              equalOpportunityDifference: null,
              groups: [
                {
                  group: 'sur',
                  trainRows: 50,
                  trainShare: 0.25,
                  testRows: 20,
                  testShare: 0.2,
                  metric: 0.6,
                  selectionRate: 0.1,
                  truePositiveRate: 0.2,
                  small: false,
                  worst: id === 2,
                },
              ],
            }
          : null,
      }),
    );
    await TestBed.configureTestingModule({
      imports: [Experiments],
      providers: [provideRouter([]), { provide: ExperimentsService, useValue: service }],
    }).compileComponents();
    fixture = TestBed.createComponent(Experiments);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('offers only finished runs and preselects the two most recent', () => {
    expect(component.experiments.map((e) => e.id)).toEqual([1, 2, 3]);
    expect(component.selectedIds).toEqual([3, 2]);
    expect(component.compared.map((e) => e.id)).toEqual([3, 2]);
  });

  it('shows the AI-generated verdict and the metrics side by side', () => {
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('El experimento 2 es el mejor');
    expect(text).toContain('Generado por IA');
    expect(text).toContain('Exactitud (accuracy)');
    expect(component.rocSeries).toHaveLength(2);
    expect(component.importanceRows[0].feature).toBe('edad');
  });

  it('allows at most three experiments', () => {
    component.toggle(1);
    expect(component.selectedIds).toHaveLength(3);
    component.toggle(4);
    expect(component.selectedIds).not.toContain(4);
    expect(component.canToggle(4)).toBe(false);
  });

  it('stops comparing when fewer than two are selected', () => {
    component.toggle(3);
    expect(component.compared).toEqual([]);
    expect(component.sentence).toBeNull();
  });

  it('compares group gaps on the columns every run can be split by', () => {
    expect(component.groupColumns).toEqual(['region', 'sexo']);
    component.selectGroupColumn('sexo');
    expect(component.groupReports).toHaveLength(2);
    expect(component.gapText(component.groupReports[1]?.demographicParityDifference)).toBe(
      '25 % · Diferencia grande',
    );
    expect(component.worstGroup(component.groupReports[1])).toBe('sur (60 % de aciertos)');
    expect(component.worstGroup(component.groupReports[0])).toBe('Ninguno destaca');
  });
});
