import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Requests that ask "is there a session?": a 401 is their normal answer. */
function isSessionCheck(method: string, url: string): boolean {
  return (
    /\/auth\/(login|logout|register-user)$/.test(url) ||
    (method === 'GET' && /\/auth\/me$/.test(url))
  );
}

/** Sends the session cookie, and turns a 401 anywhere into "sign in again". */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // AuthService itself uses HttpClient, so it is only looked up when needed.
  const injector = inject(Injector);

  return next(req.clone({ withCredentials: true })).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !isSessionCheck(req.method, req.url)
      ) {
        injector.get(AuthService).sessionExpired();
      }
      return throwError(() => error);
    }),
  );
};
