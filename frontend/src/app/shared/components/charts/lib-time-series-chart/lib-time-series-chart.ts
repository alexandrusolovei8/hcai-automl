import { timeSeriesDescription } from '../../../../core/utils/chart-descriptions';
import { CommonModule } from '@angular/common';
import { Component, inject, Input, OnChanges } from '@angular/core';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { themeColor, withAlpha } from '../../../../core/theme/theme-colors';
import { ThemeService } from '../../../../core/theme/theme.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-time-series-chart',
  standalone: true,
  imports: [CommonModule, BaseChartDirective],
  templateUrl: './lib-time-series-chart.html',
  styleUrl: './lib-time-series-chart.scss',
})
export class LibTimeSeriesChart implements OnChanges {
  @Input() timeSeriesData!: { time: string[]; actual: number[]; predicted: number[] };

  public chartData: ChartConfiguration<'line'>['data'] | undefined;

  public chartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    elements: {
      point: {
        radius: 0,
        hitRadius: 10,
        hoverRadius: 5,
      },
      line: {
        tension: 0.2,
      },
    },
    scales: {
      x: {
        title: { display: true, text: 'Línea Temporal (Últimos 200 registros)' },
        ticks: { maxTicksLimit: 10 },
      },
      y: {
        title: { display: true, text: 'Valor' },
      },
    },
    plugins: {
      tooltip: {
        mode: 'index',
        intersect: false,
      },
      legend: {
        display: true,
        position: 'top',
      },
    },
  };

  constructor() {
    // Redraw with the new colours when the user switches light / dark mode.
    inject(ThemeService)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.ngOnChanges());
  }

  ngOnChanges(): void {
    if (this.timeSeriesData && this.timeSeriesData.actual.length > 0) {
      this._buildChart();
    }
  }

  private _buildChart(): void {
    this.chartData = {
      labels: this.timeSeriesData.time,
      datasets: [
        {
          data: this.timeSeriesData.actual,
          label: 'Valor Real',
          borderColor: themeColor('chart-1'),
          backgroundColor: withAlpha(themeColor('chart-1'), 0.1),
          fill: true,
          borderWidth: 2,
        },
        {
          data: this.timeSeriesData.predicted,
          label: 'Predicción del Modelo',
          borderColor: themeColor('chart-2'),
          borderDash: [5, 5],
          fill: false,
        },
      ],
    };
  }

  /** Text alternative read by screen readers instead of the canvas. */
  get description(): string {
    return timeSeriesDescription(
      this.timeSeriesData?.time ?? [],
      this.timeSeriesData?.actual ?? [],
      this.timeSeriesData?.predicted ?? [],
    );
  }
}
