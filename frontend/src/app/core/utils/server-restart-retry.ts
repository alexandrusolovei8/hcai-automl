import { HttpErrorResponse } from '@angular/common/http';
import { MonoTypeOperatorFunction, retry, throwError, timer } from 'rxjs';

/**
 * Training runs inside the API process. When it runs out of memory the server
 * is killed and Docker starts it again, which takes up to a minute or two.
 * Meanwhile requests fail with a network error or a 502/503/504 from the
 * proxy; anything else (401, 404, ...) is a real answer and is not retried.
 */
export function isServerUnavailable(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 502);
}

/** Retries while the server restarts, telling the caller before each retry. */
export function retryWhileServerRestarts<T>(
  onRetry: (attempt: number) => void,
  maxAttempts = 40,
  delayMs = 3000,
): MonoTypeOperatorFunction<T> {
  return retry({
    count: maxAttempts,
    delay: (error: unknown, attempt: number) => {
      if (!isServerUnavailable(error)) return throwError(() => error);
      onRetry(attempt);
      return timer(delayMs);
    },
  });
}
