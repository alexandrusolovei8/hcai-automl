import { HttpErrorResponse } from '@angular/common/http';
import { defer, Observable, of, throwError } from 'rxjs';

import { isServerUnavailable, retryWhileServerRestarts } from './server-restart-retry';

const httpError = (status: number) => new HttpErrorResponse({ status });

/** Fails with the given errors, one per subscription, then emits 'ok'. */
function failing(errors: unknown[]): Observable<string> {
  let calls = 0;
  return defer(() => (calls < errors.length ? throwError(() => errors[calls++]) : of('ok')));
}

describe('server-restart-retry', () => {
  it('treats network errors and proxy 5xx as a restarting server', () => {
    expect(isServerUnavailable(httpError(0))).toBe(true);
    expect(isServerUnavailable(httpError(502))).toBe(true);
    expect(isServerUnavailable(httpError(504))).toBe(true);
    expect(isServerUnavailable(httpError(500))).toBe(false);
    expect(isServerUnavailable(httpError(401))).toBe(false);
    expect(isServerUnavailable(new Error('x'))).toBe(false);
  });

  it('keeps going after the server comes back', () => {
    const attempts: number[] = [];
    const values: string[] = [];
    failing([httpError(502), httpError(0)])
      .pipe(retryWhileServerRestarts((n) => attempts.push(n), 5, 0))
      .subscribe((v) => values.push(v));
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        expect(attempts).toEqual([1, 2]);
        expect(values).toEqual(['ok']);
        resolve();
      }, 20),
    );
  });

  it('does not retry a real error answer', () => {
    let error: unknown = null;
    const attempts: number[] = [];
    failing([httpError(401)])
      .pipe(retryWhileServerRestarts((n) => attempts.push(n), 5, 0))
      .subscribe({ error: (e) => (error = e) });
    expect(attempts).toEqual([]);
    expect((error as HttpErrorResponse).status).toBe(401);
  });

  it('gives up after the last attempt', () => {
    let error: unknown = null;
    failing([httpError(502), httpError(502), httpError(502)])
      .pipe(retryWhileServerRestarts(() => undefined, 2, 0))
      .subscribe({ error: (e) => (error = e) });
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        expect((error as HttpErrorResponse).status).toBe(502);
        resolve();
      }, 20),
    );
  });
});
