import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import {
  InputField,
  ShapCost,
  ShapData,
  SinglePrediction,
} from '../../../../core/interfaces/prediction.interface';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { PredictionService } from '../../../../core/services/prediction/prediction.service';
import { EDIT_PAUSE_MS, LibWhatIf } from './lib-what-if';

const field = (name: string, changes: Partial<InputField> = {}): InputField => ({
  name,
  kind: 'numeric',
  description: null,
  default: 30,
  min: 18,
  max: 70,
  integer: true,
  options: [],
  ...changes,
});

const answer = (prediction: string, changes: Partial<SinglePrediction> = {}): SinglePrediction => ({
  rowId: 0,
  prediction,
  originalData: { edad: 30 },
  confidence: null,
  lowConfidence: false,
  lower: null,
  upper: null,
  outOfRange: [],
  probabilities: null,
  ...changes,
});

const shap: ShapData = {
  baseValue: 100,
  explainedClass: null,
  explanations: [{ feature: 'edad', originalValue: 30, contribution: 20 }],
};
const quick: ShapCost = { estimatedSeconds: 1, slow: false, reasons: [] };
const slow: ShapCost = { estimatedSeconds: 90, slow: true, reasons: [] };

describe('LibWhatIf', () => {
  let fixture: ComponentFixture<LibWhatIf>;
  let host: HTMLElement;
  const level = signal('Bajo');
  const service = {
    getInputSchema: vi.fn(),
    predictOne: vi.fn(),
    getShapCost: vi.fn(),
    getShapExplanation: vi.fn(),
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    level.set('Bajo');
    Object.values(service).forEach((mock) => mock.mockReset());
    service.getInputSchema.mockReturnValue(
      of([
        field('edad'),
        field('ciudad', { kind: 'categorical', default: 'Vigo', options: ['Vigo', 'Lugo'] }),
        field('fumador', { kind: 'boolean', default: false }),
      ]),
    );
    service.predictOne.mockReturnValue(of(answer('120')));
    service.getShapCost.mockReturnValue(of(quick));
    service.getShapExplanation.mockReturnValue(of(shap));
    await TestBed.configureTestingModule({
      imports: [LibWhatIf],
      providers: [
        { provide: PredictionService, useValue: service },
        { provide: AuthService, useValue: { getUserExpLevel: () => level() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(LibWhatIf);
    host = fixture.nativeElement;
    fixture.componentRef.setInput('projectId', 1);
    fixture.detectChanges();
  });

  afterEach(() => vi.useRealTimers());

  const simulate = () => {
    fixture.componentInstance.simulate();
    fixture.detectChanges();
  };

  it('draws one control per input of the model, the most important first', () => {
    fixture.componentRef.setInput('importance', { ciudad: 0.5, edad: 0.1 });
    fixture.detectChanges();
    expect(fixture.componentInstance.fields().map((f) => f.name)).toEqual([
      'ciudad',
      'edad',
      'fumador',
    ]);
    expect(host.querySelectorAll('mat-select').length).toBe(1);
    expect(host.querySelectorAll('input[type="number"]').length).toBe(1);
    expect(host.querySelectorAll('mat-slide-toggle').length).toBe(1);
    expect(host.textContent).toContain('Visto al entrenar: de 18 a 70');
  });

  it('predicts with the values of the form and explains that case', () => {
    simulate();
    expect(service.predictOne).toHaveBeenCalledWith(1, {
      edad: 30,
      ciudad: 'Vigo',
      fumador: false,
    });
    expect(service.getShapExplanation).toHaveBeenCalledWith(1, { edad: 30 });
    expect(host.querySelector('.value')?.textContent).toBe('120');
    expect(host.querySelector('.sentence')?.textContent).toContain('edad (30) sube el resultado');
    expect(host.querySelector('lib-shap-chart')).not.toBeNull();
  });

  it('predicts again after an edit, once, and compares with the first case', () => {
    simulate();
    service.predictOne.mockReturnValue(of(answer('150')));
    fixture.componentInstance.setValue('edad', 4);
    fixture.componentInstance.setValue('edad', 45);
    vi.advanceTimersByTime(EDIT_PAUSE_MS);
    fixture.detectChanges();
    expect(service.predictOne).toHaveBeenCalledTimes(2);
    expect(service.predictOne.mock.calls[1][1]['edad']).toBe(45);
    expect(host.querySelector('.comparison')?.textContent).toContain('+30 (+25 %)');
  });

  it('waits for the button before the first prediction', () => {
    fixture.componentInstance.setValue('edad', 45);
    vi.advanceTimersByTime(EDIT_PAUSE_MS);
    expect(service.predictOne).not.toHaveBeenCalled();
  });

  it('shows a spinner while the explanation is on its way, and ignores an old one', () => {
    const first = new Subject<ShapData>();
    service.getShapExplanation.mockReturnValueOnce(first);
    simulate();
    expect(host.querySelector('.explanation mat-progress-spinner')).not.toBeNull();

    simulate();
    first.next({ ...shap, baseValue: 1 });
    expect(fixture.componentInstance.shap()?.baseValue).toBe(100);
    expect(host.querySelector('.explanation mat-progress-spinner')).toBeNull();
  });

  it('asks before an explanation that would take long', () => {
    service.getShapCost.mockReturnValue(of(slow));
    simulate();
    expect(service.getShapExplanation).not.toHaveBeenCalled();
    const button = host.querySelector<HTMLButtonElement>('.explanation button')!;
    expect(button.textContent).toContain('1 min 30 s');
    button.click();
    expect(service.getShapExplanation).toHaveBeenCalledTimes(1);
  });

  it('shows the probability of each class and the warnings', () => {
    service.predictOne.mockReturnValue(
      of(
        answer('sí', {
          confidence: 0.55,
          lowConfidence: true,
          probabilities: { no: 0.45, sí: 0.55 },
          outOfRange: ['«edad» = 120 está fuera del rango'],
        }),
      ),
    );
    simulate();
    const items = [...host.querySelectorAll('.probabilities li')].map((li) => li.textContent);
    expect(items[0]).toContain('sí');
    expect(items[0]).toContain('55 %');
    expect(host.textContent).toContain('El modelo duda');
    expect(host.textContent).toContain('«edad» = 120');
  });

  it('says what went wrong, and lets the user try again', () => {
    service.predictOne.mockReturnValueOnce(throwError(() => new Error('down')));
    simulate();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('No se pudo calcular');
    simulate();
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('starts over with another model, but not when the id of the same one arrives', () => {
    fixture.componentRef.setInput('experimentId', 5);
    fixture.detectChanges();
    fixture.componentRef.setInput('experimentId', null);
    fixture.detectChanges();
    expect(service.getInputSchema).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput('experimentId', 6);
    fixture.detectChanges();
    expect(service.getInputSchema).toHaveBeenCalledTimes(2);
  });

  it('adds the numbers behind the explanation from the level Medio on', () => {
    simulate();
    expect(host.querySelector('.numbers')).toBeNull();
    level.set('Medio');
    fixture.detectChanges();
    expect(host.querySelector('.numbers')?.textContent).toContain('100');
  });
});
