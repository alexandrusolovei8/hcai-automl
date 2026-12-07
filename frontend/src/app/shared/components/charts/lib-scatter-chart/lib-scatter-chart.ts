import { scatterDescription } from '../../../../core/utils/chart-descriptions';
import { CommonModule } from '@angular/common';
import { Component, inject, Input, OnChanges } from '@angular/core';
import { ChartData, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { themeColor, withAlpha } from '../../../../core/theme/theme-colors';
import { ThemeService } from '../../../../core/theme/theme.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-scatter-chart',
  standalone: true,
  imports: [CommonModule, BaseChartDirective],
  templateUrl: './lib-scatter-chart.html',
  styleUrl: './lib-scatter-chart.scss',
})
export class LibScatterChart implements OnChanges {
  @Input() scatterData!: { actual: number[]; predicted: number[] };

  public chartData: ChartData<'scatter'> | undefined;

  public chartOptions: ChartOptions<'scatter'> = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: {
        title: { display: true, text: 'Valor Real' },
      },
      y: {
        title: { display: true, text: 'Predicción del Modelo' },
      },
    },
    plugins: {
      tooltip: {
        callbacks: {
          label: (context) => `Real: ${context.parsed.x}, Predicho: ${context.parsed.y}`,
        },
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
    if (this.scatterData && this.scatterData.actual.length > 0) {
      this._buildChart();
    }
  }

  private _buildChart(): void {
    const points = this.scatterData.actual.map((val, index) => ({
      x: val,
      y: this.scatterData.predicted[index],
    }));

    const allValues = [...this.scatterData.actual, ...this.scatterData.predicted];
    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);

    this.chartData = {
      datasets: [
        {
          label: 'Predicciones',
          data: points,
          backgroundColor: withAlpha(themeColor('chart-1'), 0.6),
          borderColor: themeColor('chart-1'),
          pointRadius: 4,
          pointHoverRadius: 6,
          order: 2,
        },

        {
          label: 'Ajuste Perfecto',
          data: [
            { x: minVal, y: minVal },
            { x: maxVal, y: maxVal },
          ],
          showLine: true,
          borderColor: themeColor('chart-2'),
          borderWidth: 2,
          borderDash: [5, 5],
          fill: false,
          pointRadius: 0,
          order: 1,
        },
      ],
    };
  }

  /** Text alternative read by screen readers instead of the canvas. */
  get description(): string {
    return scatterDescription(this.scatterData?.actual ?? [], this.scatterData?.predicted ?? []);
  }
}
