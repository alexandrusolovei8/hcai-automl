/**
 * Colours for Chart.js, which draws on a canvas and cannot use CSS variables.
 * They are read from the same --hc-* custom properties the stylesheets use
 * (styles/_colors.scss), so charts follow the design tokens and dark mode.
 * The fallbacks (light values) apply where styles are not loaded, e.g. tests.
 */
const FALLBACK = {
  'chart-1': '#3f51b5',
  'chart-2': '#c2570c',
  'chart-3': '#0f8a68',
  'chart-reference': '#757575',
  'chart-positive': '#d6004a',
  'chart-negative': '#0072c6',
  'chart-grid': '#e5e7eb',
  'chart-axis': '#000000',
  'chart-text': '#444444',
  'color-success': '#15803d',
  'alert-text': '#b91c1c',
  'primary-color': '#3f51b5',
} as const;

export type ThemeColor = keyof typeof FALLBACK;

export function themeColor(token: ThemeColor): string {
  if (typeof document === 'undefined') return FALLBACK[token];
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(`--hc-${token}`)
    .trim();
  return value || FALLBACK[token];
}

/** Series colours for up to three compared experiments (distinct in hue and in dash). */
export function seriesColors(): string[] {
  return [themeColor('chart-1'), themeColor('chart-2'), themeColor('chart-3')];
}

/** `#rrggbb` with transparency, for fills (canvas has no CSS variables or color-mix). */
export function withAlpha(hex: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return hex;
  const n = parseInt(match[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
