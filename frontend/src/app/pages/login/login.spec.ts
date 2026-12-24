import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth/auth.service';
import { NotificationService } from '../../core/services/notification.service';

import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  const login = vi.fn();
  const showNotification = vi.fn();

  beforeEach(async () => {
    login.mockReset();
    showNotification.mockReset();
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login } },
        { provide: NotificationService, useValue: { showNotification } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    await fixture.whenStable();
    component.loginForm.setValue({ email: 'ana@example.com', password: 'secreta' });
  });

  function submitFrom(url: string): unknown {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue(url);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    component.onSubmit();
    return navigate.mock.calls[0]?.[0];
  }

  it('goes to the dashboard', () => {
    login.mockReturnValue(of({}));
    expect(submitFrom('/login')).toBe('/inicio');
  });

  it('goes back to the page that asked for a session', () => {
    login.mockReturnValue(of({}));
    expect(submitFrom('/login?returnUrl=%2Fentrenamiento%3Fproyecto%3D3')).toBe(
      '/entrenamiento?proyecto=3',
    );
  });

  it('explains a failure even without an answer from the server', () => {
    login.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    expect(submitFrom('/login')).toBeUndefined();
    expect(showNotification.mock.calls[0][0]).toContain('No se pudo iniciar sesión');
    expect(component.isSubmitting()).toBe(false);
  });
});
