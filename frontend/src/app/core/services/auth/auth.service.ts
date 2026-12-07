import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { catchError, map, Observable, of, tap } from 'rxjs';
import {
  AuthResponse,
  LoginRequestDTO,
  RegisterRequestDTO,
  UserResponseDTO,
} from '../../interfaces/auth.interface';
import { APP_ROUTES } from '../../../app.routes';
import { RegisterUserMapper } from '../../../pages/register-user/register-user.mapper';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private _baseUrl = environment.apiUrl;

  private _http = inject(HttpClient);
  private _router = inject(Router);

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
      .pipe(map((dto) => RegisterUserMapper.toRegisterRequestDTO(dto)));
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  login(data: LoginRequestDTO): Observable<any> {
    const loginData = {
      email: data.email,
      password: data.password,
    };
    return this._http.post(`${this._baseUrl}/auth/login`, loginData, { withCredentials: true });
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

    localStorage.removeItem('userName');
    localStorage.removeItem('experienceLevel');
    localStorage.removeItem('selectedProjectId');
    this._router.navigate(['/' + APP_ROUTES.LOGIN]);
  }

  verifySession(): Observable<boolean> {
    return this.me().pipe(
      tap((user) => {
        localStorage.setItem('userName', user.username);
        localStorage.setItem('experienceLevel', user.experienceLevel);
      }),
      map(() => true),
      catchError(() => {
        localStorage.removeItem('userName');
        localStorage.removeItem('experienceLevel');
        localStorage.removeItem('selectedProjectId');
        return of(false);
      }),
    );
  }

  isAuthenticated(): boolean {
    return localStorage.getItem('userName') !== null;
  }

  getUserExpLevel(): string | null {
    return localStorage.getItem('experienceLevel');
  }
}
