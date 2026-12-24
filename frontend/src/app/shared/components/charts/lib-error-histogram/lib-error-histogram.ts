import { HistogramBin, histogramBins } from '../../../../core/utils/bar-chart';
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
      x: { title: { display: true, text: 'Error (real menos predicho)' } },
      y: { title: { display: true, text: 'Número de filas' } },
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
    const bins = histogramBins(this.errors);
    this.chartData = {
      labels: bins.map((bin) => bin.label),
      datasets: [
        {
          data: bins.map((bin) => bin.count),
          label: 'Número de filas',
          backgroundColor: bins.map((bin) =>
            this._holdsZero(bin)
              ? themeColor('color-success')
              : withAlpha(themeColor('chart-1'), 0.7),
          ),
          borderColor: themeColor('chart-1'),
          borderWidth: 1,
          barPercentage: 1,
          categoryPercentage: 1,
          maxBarThickness: 80,
        },
      ],
    };
  }

  /** The bin of the (almost) exact predictions, drawn in green. */
  private _holdsZero(bin: HistogramBin): boolean {
    return bin.start === bin.end ? bin.start === 0 : bin.start <= 0 && bin.end > 0;
  }

  /** Text alternative read by screen readers instead of the canvas. */
  get description(): string {
    return errorHistogramDescription(this.errors ?? []);
  }
}
