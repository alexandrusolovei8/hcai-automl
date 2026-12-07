import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LibPredictionMetrics } from './lib-prediction-metrics';

describe('LibPredictionMetrics', () => {
  let fixture: ComponentFixture<LibPredictionMetrics>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LibPredictionMetrics] }).compileComponents();
    fixture = TestBed.createComponent(LibPredictionMetrics);
  });

  it('puts the plain sentence first and one tab per chart below', () => {
    const c = fixture.componentInstance;
    c.selectedProblemType = 'binary';
    c.metricsData = {
      accuracy: 0.9,
      rocAuc: 0.95,
      rocCurve: { fpr: [0, 1], tpr: [0, 1] },
      confusionMatrix: [
        [5, 1],
        [1, 3],
      ],
      classNames: ['no', 'sí'],
    };
    c.featureImportanceData = { edad: 0.4 };
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.summary-sentence')?.textContent).toContain('90 de cada 100');
    const tabs = Array.from(host.querySelectorAll('[role="tab"]'), (t) => t.textContent?.trim());
    expect(tabs).toEqual(['Curva ROC', 'Matriz de confusión', 'Importancia de las variables']);
  });

  it('hides the chart tabs when there is nothing to draw', () => {
    const c = fixture.componentInstance;
    c.selectedProblemType = 'multiclass';
    c.metricsData = { accuracy: 0.5 };
    fixture.detectChanges();
    expect(c.hasCharts).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('mat-tab-group')).toBeNull();
  });
});
