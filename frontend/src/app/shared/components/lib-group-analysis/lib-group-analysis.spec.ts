import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GroupAnalysis } from '../../../core/interfaces/fairness.interface';
import { ExperimentsService } from '../../../core/services/experiments/experiments.service';
import { LibGroupAnalysis } from './lib-group-analysis';

const analysis = (highCriticality: boolean, column?: string): GroupAnalysis => ({
  available: ['region', 'sexo'],
  suggested: ['sexo'],
  highCriticality,
  report: column
    ? {
        column,
        metric: 'accuracy',
        higherIsBetter: true,
        positiveClass: 'sí',
        demographicParityDifference: 0.3,
        equalOpportunityDifference: 0.05,
        groups: [
          {
            group: 'h',
            trainRows: 95,
            trainShare: 0.95,
            testRows: 40,
            testShare: 0.8,
            metric: 0.95,
            selectionRate: 0.5,
            truePositiveRate: 0.9,
            small: false,
            worst: false,
          },
          {
            group: 'm',
            trainRows: 5,
            trainShare: 0.03,
            testRows: 10,
            testShare: 0.2,
            metric: 0.6,
            selectionRate: 0.2,
            truePositiveRate: 0.85,
            small: false,
            worst: true,
          },
        ],
      }
    : null,
});

describe('LibGroupAnalysis', () => {
  let fixture: ComponentFixture<LibGroupAnalysis>;
  const service = { groups: vi.fn() };

  const render = (highCriticality: boolean, excluded: string[] = []) => {
    service.groups.mockImplementation((_p: number, _e: number, column?: string) =>
      of(analysis(highCriticality, column)),
    );
    fixture = TestBed.createComponent(LibGroupAnalysis);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('experimentId', 7);
    fixture.componentRef.setInput('excludedColumns', excluded);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(async () => {
    service.groups.mockReset();
    await TestBed.configureTestingModule({
      imports: [LibGroupAnalysis],
      providers: [{ provide: ExperimentsService, useValue: service }],
    }).compileComponents();
  });

  it('waits for the user to pick a column on normal projects', () => {
    const element = render(false);
    expect(service.groups).toHaveBeenCalledTimes(1);
    expect(element.querySelector('table')).toBeNull();
    expect(element.textContent).not.toContain('criticidad alta');
  });

  it('analyses the first sensitive column by default on high-criticality projects', () => {
    const element = render(true);
    expect(service.groups).toHaveBeenLastCalledWith(5, 7, 'sexo');
    const text = element.textContent ?? '';
    expect(text).toContain('criticidad alta');
    expect(text).toContain('Peor grupo');
    expect(text).toContain('Para «m» el modelo acierta el 60 %');
    expect(text).toContain('Diferencia grande');
    expect(text).toContain('Diferencia pequeña');
    expect(text).toContain('apenas vio ejemplos de m');
  });

  it('offers to retrain without the column and emits it', () => {
    const element = render(true);
    const emitted: string[] = [];
    fixture.componentInstance.retrainWithout.subscribe((c: string) => emitted.push(c));
    const button = element.querySelector('.mitigation button') as HTMLButtonElement;
    button.click();
    expect(emitted).toEqual(['sexo']);
  });

  it('does not offer it when the run already left the column out', () => {
    const element = render(true, ['sexo']);
    expect(element.querySelector('.mitigation')).toBeNull();
    expect(element.textContent).toContain('ya se entrenó sin «sexo»');
  });
});
