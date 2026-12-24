import { TestBed } from '@angular/core/testing';
import { LibSampleDatasets } from './lib-sample-datasets';

const sample = (key: string) => ({
  key,
  title: `Ejemplo ${key}`,
  summary: 'Resumen',
  icon: 'home',
  problem_type: 'regression',
  rows: 100,
  highlight: 'SHAP',
});

describe('LibSampleDatasets', () => {
  const render = (loadingKey: string | null) => {
    const fixture = TestBed.createComponent(LibSampleDatasets);
    fixture.componentRef.setInput('samples', [sample('a'), sample('b')]);
    fixture.componentRef.setInput('loadingKey', loadingKey);
    const chosen = vi.fn();
    fixture.componentInstance.chosen.subscribe(chosen);
    fixture.detectChanges();
    const buttons = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.sample'),
    ];
    return { buttons, chosen };
  };

  it('loads the example that is clicked', () => {
    const { buttons, chosen } = render(null);
    buttons[1].click();
    expect(chosen).toHaveBeenCalledWith('b');
  });

  it('shows which one is loading and blocks the others', () => {
    const { buttons } = render('a');
    expect(buttons.every((b) => b.disabled)).toBe(true);
    expect(buttons[0].querySelector('mat-progress-spinner')).not.toBeNull();
    expect(buttons[1].querySelector('mat-progress-spinner')).toBeNull();
  });
});
