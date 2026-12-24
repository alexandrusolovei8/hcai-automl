import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { NotificationService } from '../notification.service';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('expired sessions', () => {
  const navigate = vi.fn();
  const showNotification = vi.fn();
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    navigate.mockReset();
    showNotification.mockReset();
    localStorage.setItem('userName', 'Ana');
    localStorage.setItem('experienceLevel', 'Bajo');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigate, url: '/entrenamiento?proyecto=3' } },
        { provide: NotificationService, useValue: { showNotification } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => localStorage.clear());

  function fail(url: string, status: number): void {
    http.get(url).subscribe({ error: () => undefined });
    backend.expectOne(url).flush({ detail: 'x' }, { status, statusText: 'x' });
  }

  it('asks to sign in again, once, and remembers the page', () => {
    fail('/dataset/3/status', 401);
    fail('/dataset/projects', 401);
    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(showNotification.mock.calls[0][0]).toContain('sesión ha caducado');
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/login'], {
      queryParams: { returnUrl: '/entrenamiento?proyecto=3' },
    });
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(false);
  });

  it('leaves other errors and the session check alone', () => {
    fail('/dataset/3/status', 500);
    fail(`${environment.apiUrl}/auth/me`, 401);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('switching the level updates the account and every reader at once', () => {
    const auth = TestBed.inject(AuthService);
    expect(auth.getUserExpLevel()).toBe('Bajo');
    auth.updateExperienceLevel('Alto' as never).subscribe();
    const request = backend.expectOne(`${environment.apiUrl}/auth/me`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ experience_level: 'Alto' });
    request.flush({ name: 'Ana', experience_level: 'Alto' });
    expect(auth.getUserExpLevel()).toBe('Alto');
    expect(localStorage.getItem('experienceLevel')).toBe('Alto');
  });
});
