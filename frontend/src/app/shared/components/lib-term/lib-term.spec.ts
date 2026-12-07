import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LibTerm } from './lib-term';

describe('LibTerm', () => {
  let fixture: ComponentFixture<LibTerm>;

  const render = (label: string, key = '') => {
    fixture = TestBed.createComponent(LibTerm);
    fixture.componentRef.setInput('label', label);
    fixture.componentRef.setInput('key', key);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LibTerm] }).compileComponents();
  });

  it('makes a known term focusable and gives it its definition', () => {
    const term = render('RMSE (Error Cuadrático)', 'rmse').querySelector('.term');
    expect(term).not.toBeNull();
    expect(term!.getAttribute('tabindex')).toBe('0');
    expect(term!.getAttribute('aria-label')).toContain('Error típico');
    expect(term!.textContent).toBe('RMSE (Error Cuadrático)');
  });

  it('renders an unknown term as plain text', () => {
    const host = render('Algo desconocido');
    expect(host.querySelector('.term')).toBeNull();
    expect(host.textContent?.trim()).toBe('Algo desconocido');
  });
});
