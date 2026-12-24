import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth/auth.service';
import { GlossaryService } from '../../core/services/glossary/glossary.service';
import { BUILT_IN_GLOSSARY } from '../../core/utils/glossary-terms';
import { filterGlossary, Help, mergeGlossaries } from './help';

describe('glossary helpers', () => {
  it('adds stored terms that the built-in glossary does not cover', () => {
    const merged = mergeGlossaries(BUILT_IN_GLOSSARY, [
      { term: 'rmse', definition: 'duplicado' },
      { term: 'Hiperparámetro', definition: 'Ajuste del algoritmo.' },
    ]);
    expect(merged).toHaveLength(BUILT_IN_GLOSSARY.length + 1);
    expect(merged.some((e) => e.term === 'Hiperparámetro')).toBe(true);
    // Written for the level of the user, so it wins over the general one.
    expect(merged.find((e) => e.term === 'RMSE')?.definition).toBe('duplicado');
  });

  it('searches names, aliases and definitions without accents', () => {
    expect(filterGlossary(BUILT_IN_GLOSSARY, 'confusion').map((e) => e.term)).toContain(
      'Matriz de confusión',
    );
    expect(filterGlossary(BUILT_IN_GLOSSARY, 'overfitting').map((e) => e.term)).toEqual([
      'Sobreajuste',
    ]);
    expect(filterGlossary(BUILT_IN_GLOSSARY, '')).toHaveLength(BUILT_IN_GLOSSARY.length);
  });
});

describe('Help', () => {
  let fixture: ComponentFixture<Help>;
  const getGlossary = vi.fn();
  const level = signal('Bajo');

  beforeEach(async () => {
    getGlossary.mockReset();
    level.set('Bajo');
    await TestBed.configureTestingModule({
      imports: [Help],
      providers: [
        { provide: GlossaryService, useValue: { getGlossary } },
        { provide: AuthService, useValue: { getUserExpLevel: () => level() } },
      ],
    }).compileComponents();
  });

  it('lists built-in and stored terms and filters them', async () => {
    getGlossary.mockReturnValue(of([{ term: 'Hiperparámetro', definition: 'Ajuste.' }]));
    fixture = TestBed.createComponent(Help);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(getGlossary).toHaveBeenCalledWith('Bajo');
    expect(host.querySelectorAll('.term-row').length).toBe(BUILT_IN_GLOSSARY.length + 1);

    fixture.componentInstance.query.set('hiperpar');
    fixture.detectChanges();
    expect(host.querySelectorAll('.term-row').length).toBe(1);

    fixture.componentInstance.query.set('zzz');
    fixture.detectChanges();
    expect(host.querySelector('.empty')?.textContent).toContain('zzz');
  });

  it('loads the definitions of the new level when the user switches', () => {
    getGlossary.mockImplementation((l: string) => of([{ term: 'RMSE', definition: `Para ${l}` }]));
    fixture = TestBed.createComponent(Help);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Para Bajo');
    level.set('Alto');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Para Alto');
    expect(fixture.nativeElement.textContent).not.toContain('Para Bajo');
  });

  it('keeps the built-in terms when the stored glossary fails', () => {
    getGlossary.mockReturnValue(throwError(() => new Error('offline')));
    fixture = TestBed.createComponent(Help);
    fixture.detectChanges();
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('.term-row');
    expect(rows.length).toBe(BUILT_IN_GLOSSARY.length);
  });
});
