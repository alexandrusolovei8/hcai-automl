/**
 * Where to go after signing in. Only paths of this app are accepted: the value
 * comes from the address bar, and an absolute or `//host` URL would let a link
 * send the user to another site after they type their password.
 */
export function safeReturnUrl(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !/^\/(?![/\\])/.test(value)) return fallback;
  return /^\/(login|registro)?([?#]|$)/.test(value) ? fallback : value;
}
