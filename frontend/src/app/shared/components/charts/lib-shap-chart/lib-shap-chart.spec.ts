import { TestBed } from '@angular/core/testing';
import { provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { LibShapChart } from './lib-shap-chart';

describe('LibShapChart', () => {
  const render = (features: number) => {
    const fixture = TestBed.createComponent(LibShapChart);
    fixture.componentRef.setInput('shap', {
      baseValue: 0,
      explainedClass: 'sí',
      explanations: Array.from({ length: features }, (_, i) => ({
        feature: `columna_${i}`,
        originalValue: i,
        contribution: i % 2 ? -i : i,
      })),
    });
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibShapChart],
      providers: [provideCharts(withDefaultRegisterables())],
    }).compileComponents();
  });

  it('gets taller with more variables, up to a limit', () => {
    expect(render(12).componentInstance.height).toBeGreaterThan(render(3).componentInstance.height);
    const many = render(80).componentInstance;
    expect(many.chartData?.labels).toHaveLength(20);
    expect(many.chartData?.labels?.at(-1)).toBe('Otras 61 variables');
  });

  it('says what the colours mean and describes the chart in text', () => {
    const host = render(3).nativeElement as HTMLElement;
    expect(host.querySelector('.legend')?.textContent).toContain('A favor de «sí»');
    expect(host.querySelector('canvas')?.getAttribute('aria-label')).toContain('columna_2');
  });
});
