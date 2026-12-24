import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibStepActions } from './lib-step-actions';

describe('LibStepActions', () => {
  let fixture: ComponentFixture<LibStepActions>;

  const render = (inputs: Record<string, unknown>) => {
    fixture = TestBed.createComponent(LibStepActions);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const file = new File(['a,b\n1,2\n'], 'train.csv', { type: 'text/csv' });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LibStepActions] }).compileComponents();
  });

  it('enables the next button once both files are chosen', () => {
    const button = render({
      datasetSource: 'two_files',
      userFile: file,
      testFile: file,
    }).querySelector<HTMLButtonElement>('.nav-button--next');
    expect(button?.disabled).toBe(false);
    expect(button?.textContent).toContain('Siguiente');
  });

  it('disables the next button and says so while the files upload', () => {
    const element = render({
      datasetSource: 'two_files',
      userFile: file,
      testFile: file,
      isLoadingColumns: true,
    });
    const button = element.querySelector<HTMLButtonElement>('.nav-button--next');
    expect(button?.disabled).toBe(true);
    expect(button?.textContent).toContain('Subiendo y leyendo');
    expect(element.querySelector('[role="status"]')?.textContent).toContain('puede tardar');
  });

  it('shows that OpenML is being read and sends one request at a time', () => {
    const ready = render({ datasetSource: 'openml', openmlTaskId: '31' });
    const openml = vi.fn();
    fixture.componentInstance.nextFromOpenML.subscribe(openml);
    ready.querySelector<HTMLButtonElement>('.nav-button--next')?.click();
    expect(openml).toHaveBeenCalledTimes(1);

    const loading = render({ datasetSource: 'openml', openmlTaskId: '31', isLoadingColumns: true });
    const button = loading.querySelector<HTMLButtonElement>('.nav-button--next');
    expect(button?.disabled).toBe(true);
    expect(button?.textContent).toContain('Leyendo OpenML');
  });

  it('starts the training only with a name, a scope and a criticality', () => {
    const inputs = { currentStep: 3, datasetScope: 'Banca', datasetCriticality: 'high' };
    const blank = render({ ...inputs, datasetName: '   ' });
    expect(blank.querySelector<HTMLButtonElement>('.nav-button--next')?.disabled).toBe(true);
    expect(blank.textContent).toContain('completa: el nombre.');

    const complete = render({ ...inputs, datasetName: 'Crédito' });
    const button = complete.querySelector<HTMLButtonElement>('.nav-button--next');
    expect(button?.disabled).toBe(false);
    expect(button?.textContent).toContain('Iniciar entrenamiento');
  });
});
