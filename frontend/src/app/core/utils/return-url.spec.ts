import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  it('accepts paths of the app', () => {
    expect(safeReturnUrl('/entrenamiento?proyecto=3', '/inicio')).toBe('/entrenamiento?proyecto=3');
  });

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    '/login?returnUrl=%2Fx',
    '/',
    undefined,
    null,
  ])('falls back for %s', (value) => {
    expect(safeReturnUrl(value, '/inicio')).toBe('/inicio');
  });
});
