import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { LibNavbar } from './lib-navbar';

describe('LibNavbar', () => {
  let component: LibNavbar;
  let fixture: ComponentFixture<LibNavbar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibNavbar],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(LibNavbar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('links to the home dashboard and the help page', () => {
    const hrefs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('a'),
      (a) => a.getAttribute('href'),
    );
    expect(hrefs).toContain('/inicio');
    expect(hrefs).toContain('/ayuda');
  });

  it('moves the focus to the content from the skip link without navigating', () => {
    const host = fixture.nativeElement as HTMLElement;
    const link = host.querySelector('.skip-link') as HTMLAnchorElement;
    const event = new MouseEvent('click', { cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('main-content');
  });

  it('switches dark mode and reports it with aria-pressed', () => {
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      '.theme-toggle',
    ) as HTMLButtonElement;
    const before = button.getAttribute('aria-pressed');
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).not.toBe(before);
    component.toggleTheme();
    localStorage.removeItem('theme');
    document.documentElement.classList.remove('dark-theme');
  });
});
