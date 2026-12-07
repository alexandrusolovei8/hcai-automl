import { rocDescription } from '../../../../core/utils/chart-descriptions';
import { CommonModule } from '@angular/common';
import { Component, inject, Input, OnChanges } from '@angular/core';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { themeColor, withAlpha } from '../../../../core/theme/theme-colors';
import { ThemeService } from '../../../../core/theme/theme.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-roc-curve',
  standalone: true,
  imports: [CommonModule, BaseChartDirective],
  templateUrl: './lib-roc-curve.html',
  styleUrl: './lib-roc-curve.scss',
})
export class LibRocCurve implements OnChanges {
  @Input() rocData!: { fpr: number[]; tpr: number[] };
  @Input() auc!: number;

  public chartData: ChartConfiguration<'line'>['data'] | undefined;

  public chartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    elements: {
      point: { radius: 0 },
    },
    scales: {
      x: {
        type: 'linear',
        title: { display: true, text: 'Tasa de Falsos Positivos (FPR)' },
        min: 0,
        max: 1,
      },
      y: {
        title: { display: true, text: 'Tasa de Verdaderos Positivos (TPR)' },
        min: 0,
        max: 1,
      },
    },
    plugins: {
      legend: { display: true, position: 'bottom' },
    },
  };

  constructor() {
    // Redraw with the new colours when the user switches light / dark mode.
    inject(ThemeService)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.ngOnChanges());
  }

  ngOnChanges(): void {
    if (this.rocData && this.rocData.fpr.length > 0) {
      this._buildChart();
    }
  }

  private _buildChart(): void {
    const rocPoints = this.rocData.fpr.map((fprValue, index) => ({
      x: fprValue,
      y: this.rocData.tpr[index],
    }));

    this.chartData = {
      datasets: [
        {
          data: rocPoints,
          label: `Modelo (AUC = ${this.auc?.toFixed(3) ?? '–'})`,
          borderColor: themeColor('chart-1'),
          backgroundColor: withAlpha(themeColor('chart-1'), 0.15),
          fill: true,
          tension: 0,
        },
        {
          // Reference line: a classifier that guesses at random (AUC = 0.5).
          data: [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
          ],
          label: 'Clasificador aleatorio (AUC = 0,5)',
          borderColor: themeColor('chart-reference'),
          borderDash: [6, 6],
          borderWidth: 1,
          fill: false,
          tension: 0,
        },
      ],
    };
  }

  /** Text alternative read by screen readers instead of the canvas. */
  get description(): string {
    return rocDescription(this.auc);
  }
}
