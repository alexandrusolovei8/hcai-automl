import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { NotificationService } from '../../../core/services/notification.service';

import { LibNavbar } from './lib-navbar';

describe('LibNavbar', () => {
  let component: LibNavbar;
  let fixture: ComponentFixture<LibNavbar>;
  let http: HttpTestingController;
  const notify = vi.fn();
  const TRAININGS = `${environment.apiUrl}/dataset/active-trainings`;

  /** The menu opens in an overlay outside the component. */
  function openMenu(selector: string): HTMLElement[] {
    fixture.nativeElement.querySelector('.user-button').click();
    fixture.detectChanges();
    return Array.from(document.querySelectorAll<HTMLElement>(`.mat-mdc-menu-panel ${selector}`));
  }

  beforeEach(async () => {
    localStorage.setItem('userName', 'Ana');
    localStorage.setItem('experienceLevel', 'Bajo');
    notify.mockReset();
    await TestBed.configureTestingModule({
      imports: [LibNavbar],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: { showNotification: notify } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LibNavbar);
    component = fixture.componentInstance;
    await fixture.whenStable();
    http = TestBed.inject(HttpTestingController);
    // The indicator asks on a timer.
    await new Promise((resolve) => setTimeout(resolve));
  });

  afterEach(() => localStorage.clear());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('links to the home dashboard and the help page', () => {
    const hrefs = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a'), (a) =>
      a.getAttribute('href'),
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

  it('switches the experience level of the account from the menu', () => {
    http.expectOne(TRAININGS).flush([]);
    const options = openMenu('.level-option');
    expect(options.map((o) => o.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);

    options[2].click();
    const request = http.expectOne(`${environment.apiUrl}/auth/me`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ experience_level: 'Alto' });
    request.flush({ name: 'Ana', experience_level: 'Alto' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.user-level').textContent).toContain('Alto');
    expect(localStorage.getItem('experienceLevel')).toBe('Alto');
  });

  it('keeps the level when the change cannot be saved', () => {
    openMenu('.level-option')[1].click();
    http
      .expectOne(`${environment.apiUrl}/auth/me`)
      .flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(component.level()).toBe('Bajo');
    expect(component.isSavingLevel()).toBe(false);
    expect(notify).toHaveBeenCalled();
  });

  it('signs out from the menu', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    openMenu('.logout')[0].click();
    http.expectOne(`${environment.apiUrl}/auth/logout`).flush({});
    expect(navigate).toHaveBeenCalledWith(['/login']);
    expect(localStorage.getItem('userName')).toBeNull();
  });

  it('links to the training that is running', () => {
    http
      .expectOne(TRAININGS)
      .flush([{ project_id: 5, project_name: 'Churn', experiment_id: 9, status: 'training' }]);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('.training-indicator') as HTMLAnchorElement;
    expect(link.textContent).toContain('Churn');
    expect(link.getAttribute('href')).toBe('/entrenamiento?proyecto=5');
  });
});
