import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BatchPredictionRow } from '../../../../core/interfaces/prediction.interface';
import { LibPredictionTable, TABLE_PAGE } from './lib-prediction-table';

const row = (changes: Partial<BatchPredictionRow>): BatchPredictionRow => ({
  rowId: 1,
  prediction: 'sí',
  originalData: {},
  confidence: null,
  lowConfidence: false,
  lower: null,
  upper: null,
  outOfRange: [],
  ...changes,
});

describe('LibPredictionTable', () => {
  let component: LibPredictionTable;
  let fixture: ComponentFixture<LibPredictionTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibPredictionTable],
    }).compileComponents();

    fixture = TestBed.createComponent(LibPredictionTable);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows confidence and flags low-confidence and out-of-range rows', () => {
    fixture.componentRef.setInput('results', [
      row({ rowId: 1, confidence: 0.93 }),
      row({ rowId: 2, confidence: 0.55, lowConfidence: true }),
      row({ rowId: 3, confidence: 0.8, outOfRange: ['«edad» = 120 está fuera del rango'] }),
    ]);
    fixture.detectChanges();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')];
    expect(rows[0].textContent).toContain('93 %');
    expect(rows[0].classList).not.toContain('is-uncertain');
    expect(rows[1].textContent).toContain('Baja confianza');
    expect(rows[2].textContent).toContain('Fuera de lo visto al entrenar');
    expect(rows[2].textContent).toContain('«edad» = 120');
  });

  it('shows the 80 % band for forecasts', () => {
    fixture.componentRef.setInput('results', [row({ prediction: '10', lower: 8, upper: 12.5 })]);
    fixture.componentRef.setInput('showExplain', false);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Intervalo del 80 %');
    expect(text).toContain('8 – 12,5');
  });

  it('draws long results in pages', () => {
    const results = Array.from({ length: TABLE_PAGE + 20 }, (_, i) => row({ rowId: i + 1 }));
    fixture.componentRef.setInput('results', results);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('tbody tr').length).toBe(TABLE_PAGE);
    host.querySelector<HTMLButtonElement>('.more-rows button')!.click();
    fixture.detectChanges();
    expect(host.querySelectorAll('tbody tr').length).toBe(TABLE_PAGE + 20);
    expect(host.querySelector('.more-rows')).toBeNull();
  });

  it('shows which explanation is being calculated and blocks the others', () => {
    fixture.componentRef.setInput('results', [row({ rowId: 1 }), row({ rowId: 2 })]);
    fixture.componentRef.setInput('explainingRowId', 2);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('tbody button')];
    expect(buttons.every((b) => b.disabled)).toBe(true);
    expect(buttons[1].textContent).toContain('Calculando…');
    expect(host.querySelectorAll('mat-progress-spinner').length).toBe(1);
  });
});
