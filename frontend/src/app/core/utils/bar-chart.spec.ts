import { barChartHeight, extent, histogramBins } from './bar-chart';

describe('barChartHeight', () => {
  it('grows with the number of bars and keeps a minimum', () => {
    expect(barChartHeight(1)).toBe(200);
    expect(barChartHeight(40)).toBeGreaterThan(barChartHeight(20));
  });
});

describe('extent', () => {
  it('handles more values than a function call accepts', () => {
    expect(extent(Array.from({ length: 300_000 }, (_, i) => i))).toEqual([0, 299_999]);
  });
});

describe('histogramBins', () => {
  it('labels small errors with enough decimals', () => {
    const bins = histogramBins([-0.04, -0.01, 0, 0.02, 0.05]);
    expect(new Set(bins.map((b) => b.label)).size).toBe(bins.length);
    expect(bins.every((b) => b.label.split(' a ')[0] !== b.label.split(' a ')[1])).toBe(true);
    expect(bins.reduce((sum, b) => sum + b.count, 0)).toBe(5);
  });

  it('keeps whole numbers for large errors', () => {
    expect(histogramBins([-1500, 1500])[0].label).toBe('-1500 a -1300');
  });

  it('uses one bin when every error is the same', () => {
    expect(histogramBins([0, 0, 0])).toEqual([{ start: 0, end: 0, count: 3, label: '0' }]);
    expect(histogramBins([2.5])).toHaveLength(1);
  });

  it('ignores values that are not numbers', () => {
    expect(histogramBins([NaN, Infinity])).toEqual([]);
  });
});
