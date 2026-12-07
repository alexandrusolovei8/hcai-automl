import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LibSourceBadge } from './lib-source-badge';

describe('LibSourceBadge', () => {
  let fixture: ComponentFixture<LibSourceBadge>;

  const render = (kind: 'ai' | 'user' | 'openml', openmlTaskId: number | null = null) => {
    fixture = TestBed.createComponent(LibSourceBadge);
    fixture.componentRef.setInput('kind', kind);
    fixture.componentRef.setInput('openmlTaskId', openmlTaskId);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.source-badge') as HTMLElement;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LibSourceBadge] }).compileComponents();
  });

  it('marks model output as AI-generated, reachable by keyboard', () => {
    const badge = render('ai');
    expect(badge.textContent).toContain('Generado por IA');
    expect(badge.classList).toContain('source-badge--ai');
    expect(badge.getAttribute('tabindex')).toBe('0');
    expect(badge.getAttribute('aria-label')).toContain('Generado por IA');
  });

  it('names the OpenML task the data comes from', () => {
    const badge = render('openml', 31);
    expect(badge.textContent).toContain('OpenML');
    expect(badge.getAttribute('aria-label')).toContain('31');
  });

  it('says when the data is the user’s own', () => {
    expect(render('user').textContent).toContain('Tus datos');
  });
});
