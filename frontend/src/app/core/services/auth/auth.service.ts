import { inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { catchError, map, Observable, of, tap } from 'rxjs';
import {
  AuthResponse,
  ExperienceLevel,
  LoginRequestDTO,
  RegisterRequestDTO,
  UserResponseDTO,
} from '../../interfaces/auth.interface';
import { APP_ROUTES } from '../../../app.routes';
import { NotificationService } from '../notification.service';
import { RegisterUserMapper } from '../../../pages/register-user/register-user.mapper';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private _baseUrl = environment.apiUrl;

  private _http = inject(HttpClient);
  private _router = inject(Router);
  private _notifications = inject(NotificationService);

  // Mirror of localStorage, so the interface reacts at once to a level change.
  private readonly _userName = signal(localStorage.getItem('userName'));
  private readonly _level = signal(localStorage.getItem('experienceLevel'));
  readonly userName = this._userName.asReadonly();

  registerUser(data: RegisterRequestDTO): Observable<AuthResponse> {
    const backendData = {
      name: data.name,
      last_name: data.last_name,
      age: data.age,
      email: data.email,
      password: data.password,
      experience_level: data.experience_level,
    };
    return this._http
      .post<RegisterRequestDTO>(`${this._baseUrl}/auth/register-user`, backendData, {
        withCredentials: true,
      })
      .pipe(
        map((dto) => RegisterUserMapper.toRegisterRequestDTO(dto)),
        // Registering also signs the user in.
        tap((user) => this._storeSession(user.username, user.experienceLevel)),
      );
  }

  login(data: LoginRequestDTO): Observable<UserResponseDTO> {
    const loginData = {
      email: data.email,
      password: data.password,
    };
    return this._http
      .post<UserResponseDTO>(`${this._baseUrl}/auth/login`, loginData, { withCredentials: true })
      .pipe(tap((user) => this._storeSession(user.name, user.experience_level)));
  }

  me(): Observable<AuthResponse> {
    return this._http
      .get<UserResponseDTO>(`${this._baseUrl}/auth/me`, { withCredentials: true })
      .pipe(
        map((user) => ({
          username: user.name,
          userLastName: user.last_name,
          age: user.age,
          email: user.email,
          experienceLevel: user.experience_level,
        })),
      );
  }

  logout(): void {
    this._http
      .post(`${this._baseUrl}/auth/logout`, {}, { withCredentials: true })
      .pipe(catchError(() => of(null)))
      .subscribe();

    this._clearSession();
    this._router.navigate(['/' + APP_ROUTES.LOGIN]);
  }

  /** Change how much the interface explains and shows, here and in the account. */
  updateExperienceLevel(level: ExperienceLevel): Observable<ExperienceLevel> {
    return this._http
      .patch<UserResponseDTO>(`${this._baseUrl}/auth/me`, { experience_level: level })
      .pipe(
        tap((user) => this._storeSession(user.name, user.experience_level)),
        map((user) => user.experience_level),
      );
  }

  /**
   * The server no longer accepts the session. Several requests can fail at once
   * (status polling, a page loading), so only the first one is announced.
   */
  sessionExpired(): void {
    if (!this.isAuthenticated()) return;
    this._clearSession();
    this._notifications.showNotification(
      'Tu sesión ha caducado. Vuelve a iniciar sesión para continuar.',
      'Cerrar',
      6000,
    );
    this._router.navigate(['/' + APP_ROUTES.LOGIN], {
      queryParams: { returnUrl: this._router.url },
    });
  }

  verifySession(): Observable<boolean> {
    return this.me().pipe(
      tap((user) => {
        this._storeSession(user.username, user.experienceLevel);
      }),
      map(() => true),
      catchError(() => {
        this._clearSession();
        return of(false);
      }),
    );
  }

  isAuthenticated(): boolean {
    return this._userName() !== null;
  }

  /** Reads a signal: templates, `computed` and `effect` follow level changes. */
  getUserExpLevel(): string | null {
    return this._level();
  }

  private _storeSession(name: string, level: string): void {
    localStorage.setItem('userName', name);
    localStorage.setItem('experienceLevel', level);
    this._userName.set(name);
    this._level.set(level);
  }

  private _clearSession(): void {
    localStorage.removeItem('userName');
    localStorage.removeItem('experienceLevel');
    localStorage.removeItem('selectedProjectId');
    this._userName.set(null);
    this._level.set(null);
  }
}
