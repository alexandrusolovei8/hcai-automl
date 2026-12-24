/** Height in px of a horizontal bar chart, so each bar and its label stay readable. */
export function barChartHeight(bars: number): number {
  const AXIS_AND_TITLE = 90;
  const PER_BAR = 30;
  return Math.max(200, AXIS_AND_TITLE + bars * PER_BAR);
}

/** Smallest and largest value; a loop, because spreading a large array overflows the stack. */
export function extent(values: number[]): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return [min, max];
}

export interface HistogramBin {
  start: number;
  end: number;
  count: number;
  label: string;
}

/**
 * Equal-width bins with labels that never read "0 a 0": the decimals follow the
 * width of the bins. When every value is the same there is a single bin.
 */
export function histogramBins(values: number[], bins = 15): HistogramBin[] {
  const finite = values.filter((value) => Number.isFinite(value));
  if (!finite.length) return [];
  const [min, max] = extent(finite);
  const width = (max - min) / bins;
  // Differences below floating-point precision are the same value.
  if (width <= Math.max(Math.abs(min), Math.abs(max)) * 1e-12) {
    const label = min.toLocaleString('es-ES', { maximumFractionDigits: 4 });
    return [{ start: min, end: max, count: finite.length, label }];
  }

  const digits = Math.min(20, Math.max(0, -Math.floor(Math.log10(width))));
  const format = (value: number) =>
    // "+ 0" turns -0 into 0, so an edge just below zero does not read "-0".
    (Number(value.toFixed(digits)) + 0).toLocaleString('es-ES', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  const result = Array.from({ length: bins }, (_, i) => {
    const start = min + i * width;
    const end = i === bins - 1 ? max : start + width;
    return { start, end, count: 0, label: `${format(start)} a ${format(end)}` };
  });
  for (const value of finite) {
    result[Math.min(bins - 1, Math.floor((value - min) / width))].count++;
  }
  return result;
}
