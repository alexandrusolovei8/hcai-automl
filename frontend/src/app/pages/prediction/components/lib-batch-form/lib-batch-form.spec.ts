import { TestBed } from '@angular/core/testing';
import { LibBatchForm } from './lib-batch-form';

describe('LibBatchForm', () => {
  const render = (inputs: Record<string, unknown>) => {
    const fixture = TestBed.createComponent(LibBatchForm);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const button = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Ejecutar predicción'),
    )!;
    return { fixture, host, button };
  };

  it('asks for a file before predicting', () => {
    expect(render({}).button.disabled).toBe(true);
    const { fixture, button } = render({ selectedFile: new File(['a'], 'casos.csv') });
    const predict = vi.fn();
    fixture.componentInstance.predict.subscribe(predict);
    button.click();
    expect(predict).toHaveBeenCalledTimes(1);
  });

  it('shows a spinner and blocks a second run while predicting', () => {
    const { host, button } = render({
      selectedFile: new File(['a'], 'casos.csv'),
      isPredicting: true,
    });
    expect(button.disabled).toBe(true);
    expect(host.querySelector('mat-progress-spinner')).not.toBeNull();
  });
});
