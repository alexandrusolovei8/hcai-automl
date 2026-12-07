import { TestBed } from '@angular/core/testing';
import { LibStepIndicator } from './lib-step-indicator';

describe('LibStepIndicator', () => {
  it('marks finished steps and announces the current one', async () => {
    await TestBed.configureTestingModule({ imports: [LibStepIndicator] }).compileComponents();
    const fixture = TestBed.createComponent(LibStepIndicator);
    fixture.componentRef.setInput('steps', ['Datos', 'Columnas', 'Configuración', 'Resultados']);
    fixture.componentRef.setInput('current', 3);
    fixture.detectChanges();
    const steps = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.step')];
    expect(steps.filter((s) => s.classList.contains('is-done'))).toHaveLength(2);
    expect(steps[2].getAttribute('aria-current')).toBe('step');
    expect(steps[3].getAttribute('aria-current')).toBeNull();
  });
});
