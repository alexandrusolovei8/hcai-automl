import { HttpErrorResponse } from '@angular/common/http';

/**
 * User-facing message for a failed API call. The backend puts a Spanish message
 * meant for users in `detail`; anything else (network error, validation list)
 * falls back to `fallback`.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const detail: unknown = error.error?.detail;
    if (typeof detail === 'string' && detail.trim().length > 0) {
      return detail;
    }
  }
  return fallback;
}
