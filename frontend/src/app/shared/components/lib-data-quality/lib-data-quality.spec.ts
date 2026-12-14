import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DataQualityReport } from '../../../core/interfaces/data-quality.interface';
import { toDataQualityReport } from '../../../core/services/data-quality/data-quality.service';
import { LibDataQuality } from './lib-data-quality';

const REPORT: DataQualityReport = toDataQualityReport({
  rows: 12000,
  too_small: false,
  columns: [
    { name: 'edad', kind: 'numeric', nulls: 0, null_fraction: 0, unique: 60 },
    { name: 'ingresos', kind: 'numeric', nulls: 300, null_fraction: 0.25, unique: 900 },
  ],
  warnings: [
    {
      code: 'nulls',
      column: 'ingresos',
      severity: 'info',
      title: 'Valores vacíos en «ingresos»',
      message: 'El 25 % de las filas no tiene valor en esta columna.',
      action: 'AutoGluon rellena los vacíos por su cuenta.',
    },
    {
      code: 'imbalance',
      column: 'compra',
      severity: 'warning',
      title: 'Clases desbalanceadas',
      message: 'La clase «sí» solo aparece en el 8 % de las filas.',
      action: 'Mira el AUC ROC.',
    },
  ],
});

describe('LibDataQuality', () => {
  let fixture: ComponentFixture<LibDataQuality>;

  const render = (inputs: Record<string, unknown>) => {
    fixture = TestBed.createComponent(LibDataQuality);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LibDataQuality] }).compileComponents();
  });

  it('lists warnings before information, each with what to do', () => {
    const element = render({ report: REPORT });
    const items = [...element.querySelectorAll('.warning')];
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('Clases desbalanceadas');
    expect(items[0].textContent).toContain('Qué hacer:');
    expect(element.textContent).toContain('12.000 filas revisadas: 2 avisos.');
  });

  it('says when the report comes from a sample of a large file', () => {
    const sampled = { ...REPORT, rows: 177024, sampledRows: 20000 };
    expect(render({ report: sampled }).textContent).toContain(
      'Muestra al azar de 20.000 de 177.024 filas revisadas: 2 avisos.',
    );
  });

  it('shows empty values per column only for columns that have them', () => {
    const rows = render({ report: REPORT }).querySelectorAll('.nulls tbody tr');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('25 %');
  });

  it('says so when nothing was found', () => {
    const clean = { ...REPORT, warnings: [], columns: [] };
    expect(render({ report: clean }).textContent).toContain('no hemos encontrado problemas');
  });

  it('never blocks the flow when the check fails', () => {
    expect(render({ hasError: true }).textContent).toContain('Puedes seguir igualmente');
  });

  it('offers to exclude a likely identifier', () => {
    const report = {
      ...REPORT,
      warnings: [
        {
          code: 'likely_id' as const,
          column: 'cliente',
          severity: 'warning' as const,
          title: '«cliente» parece un identificador',
          message: 'Casi todas las filas tienen un valor distinto.',
          action: 'Exclúyela del entrenamiento.',
        },
      ],
    };
    const element = render({ report, canExclude: true });
    const emitted: string[] = [];
    fixture.componentInstance.excludeColumn.subscribe((c: string) => emitted.push(c));
    (element.querySelector('.warning button') as HTMLButtonElement).click();
    expect(emitted).toEqual(['cliente']);
  });
});
