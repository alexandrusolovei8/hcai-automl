import { seriesColors, themeColor, withAlpha } from './theme-colors';

describe('theme colours', () => {
  afterEach(() => document.documentElement.style.removeProperty('--hc-chart-1'));

  it('reads the CSS custom property when it is set', () => {
    document.documentElement.style.setProperty('--hc-chart-1', '#123456');
    expect(themeColor('chart-1')).toBe('#123456');
  });

  it('falls back to the light value when the property is missing', () => {
    expect(themeColor('chart-1')).toMatch(/^#[0-9a-f]{6}$/i);
    expect(seriesColors()).toHaveLength(3);
  });

  it('turns a hex colour into rgba and leaves other formats alone', () => {
    expect(withAlpha('#ff8000', 0.5)).toBe('rgba(255, 128, 0, 0.5)');
    expect(withAlpha('red', 0.5)).toBe('red');
  });
});
