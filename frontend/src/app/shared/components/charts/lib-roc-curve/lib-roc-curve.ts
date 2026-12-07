import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges } from '@angular/core';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';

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
      legend: { display: false },
    },
  };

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
          label: 'Curva ROC',
          fill: true,
          tension: 0,
        },
      ],
    };
  }
}
