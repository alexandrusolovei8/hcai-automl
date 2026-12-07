import { errorHistogramDescription } from '../../../../core/utils/chart-descriptions';
import { CommonModule } from '@angular/common';
import { Component, inject, Input, OnChanges } from '@angular/core';
import { ChartData, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { themeColor, withAlpha } from '../../../../core/theme/theme-colors';
import { ThemeService } from '../../../../core/theme/theme.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-error-histogram',
  standalone: true,
  imports: [CommonModule, BaseChartDirective],
  templateUrl: './lib-error-histogram.html',
  styleUrl: './lib-error-histogram.scss',
})
export class LibErrorHistogram implements OnChanges {
  @Input() errors: number[] = [];

  public chartData: ChartData<'bar'> | undefined;
  public chartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: { title: { display: true, text: 'Rango de Error' } },
      y: { title: { display: true, text: 'Frecuencia (Nº de filas)' } },
    },
    plugins: { legend: { display: false } },
  };

  constructor() {
    // Redraw with the new colours when the user switches light / dark mode.
    inject(ThemeService)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.ngOnChanges());
  }

  ngOnChanges(): void {
    if (this.errors && this.errors.length > 0) {
      this._buildHistogram();
    }
  }

  private _buildHistogram(): void {
    const numberOfBins = 15;
    const minError = Math.min(...this.errors);
    const maxError = Math.max(...this.errors);
    const binWidth = (maxError - minError) / numberOfBins;

    const binsCounts = new Array(numberOfBins).fill(0);
    const binLabels = new Array(numberOfBins);

    for (let i = 0; i < numberOfBins; i++) {
      const start = minError + i * binWidth;
      const end = start + binWidth;
      binLabels[i] = `${Math.round(start)} a ${Math.round(end)}`;
    }

    this.errors.forEach((error) => {
      let binIndex = Math.floor((error - minError) / binWidth);

      if (binIndex >= numberOfBins) binIndex = numberOfBins - 1;
      binsCounts[binIndex]++;
    });

    this.chartData = {
      labels: binLabels,
      datasets: [
        {
          data: binsCounts,
          label: 'Frecuencia de Error',
          backgroundColor: binsCounts.map((_, index) => {
            const start = minError + index * binWidth;
            const end = start + binWidth;
            if (start <= 0 && end >= 0) return themeColor('color-success');
            return withAlpha(themeColor('chart-1'), 0.7);
          }),
          borderColor: themeColor('chart-1'),
          borderWidth: 1,
          barPercentage: 1,
          categoryPercentage: 1,
        },
      ],
    };
  }

  /** Text alternative read by screen readers instead of the canvas. */
  get description(): string {
    return errorHistogramDescription(this.errors ?? []);
  }
}
