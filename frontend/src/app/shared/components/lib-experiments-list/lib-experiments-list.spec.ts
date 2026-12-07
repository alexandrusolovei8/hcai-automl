import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ExperimentSummary } from '../../../core/interfaces/experiment.interface';
import { DEFAULT_TRAINING_CONFIG } from '../../../core/services/experiments/experiment.mapper';
import { ExperimentsService } from '../../../core/services/experiments/experiments.service';
import { NotificationService } from '../../../core/services/notification.service';
import { LibExperimentsList } from './lib-experiments-list';

const experiment = (changes: Partial<ExperimentSummary>): ExperimentSummary => ({
  id: 1,
  projectId: 5,
  status: 'ready',
  config: DEFAULT_TRAINING_CONFIG,
  problemType: 'binary',
  bestModel: 'LightGBM',
  mainMetric: { metric: 'roc_auc', value: 0.912, higher_is_better: true },
  errorMessage: null,
  createdAt: new Date('2026-12-02T10:00:00Z'),
  fitSeconds: 75,
  isActive: false,
  ...changes,
});

describe('LibExperimentsList', () => {
  let fixture: ComponentFixture<LibExperimentsList>;
  const service = {
    list: vi.fn(),
    activate: vi.fn(),
    delete: vi.fn(),
  };

  beforeEach(async () => {
    service.list.mockReturnValue(
      of([
        experiment({ id: 2, status: 'failed', mainMetric: null, errorMessage: 'Sin memoria' }),
        experiment({ id: 1, isActive: true }),
        experiment({ id: 3 }),
      ]),
    );
    service.activate.mockReturnValue(of(experiment({ id: 3, isActive: true })));
    await TestBed.configureTestingModule({
      imports: [LibExperimentsList],
      providers: [
        { provide: ExperimentsService, useValue: service },
        { provide: NotificationService, useValue: { showNotification: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(LibExperimentsList);
    fixture.componentRef.setInput('projectId', 5);
    fixture.detectChanges();
  });

  it('lists every run with its configuration, result and error', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(service.list).toHaveBeenCalledWith(5);
    expect(text).toContain('Calidad media (rápida)');
    expect(text).toContain('AUC ROC: 0.912');
    expect(text).toContain('Sin memoria');
    expect(text).toContain('1 min 15 s');
  });

  it('offers "use to predict" only on finished runs that are not active', () => {
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    const hasUse = Array.from(rows).map((row) => row.textContent?.includes('Usar para predecir'));
    expect(hasUse).toEqual([false, false, true]);
  });

  it('activates and tells the parent', () => {
    const emitted: number[] = [];
    fixture.componentInstance.activeChanged.subscribe((e) => emitted.push(e.id));
    fixture.componentInstance.activate(experiment({ id: 3 }));
    expect(service.activate).toHaveBeenCalledWith(5, 3);
    expect(emitted).toEqual([3]);
  });
});
