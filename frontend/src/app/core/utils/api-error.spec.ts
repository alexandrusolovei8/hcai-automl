import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorMessage } from './api-error';

describe('apiErrorMessage', () => {
  it('returns the backend detail when it is a message', () => {
    const error = new HttpErrorResponse({
      status: 413,
      error: { detail: 'El archivo supera el tamaño máximo de 500 MB.' },
    });
    expect(apiErrorMessage(error, 'fallback')).toBe(
      'El archivo supera el tamaño máximo de 500 MB.',
    );
  });

  it('falls back for validation lists, network errors and unknown values', () => {
    const validation = new HttpErrorResponse({ status: 422, error: { detail: [{ msg: 'x' }] } });
    const network = new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') });
    expect(apiErrorMessage(validation, 'fallback')).toBe('fallback');
    expect(apiErrorMessage(network, 'fallback')).toBe('fallback');
    expect(apiErrorMessage(new Error('boom'), 'fallback')).toBe('fallback');
  });
});
