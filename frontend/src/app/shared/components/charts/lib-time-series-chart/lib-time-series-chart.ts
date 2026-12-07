import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges } from '@angular/core';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';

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
          borderColor: '#3f51b5',
          backgroundColor: 'rgba(63, 81, 181, 0.1)',
          fill: true,
          borderWidth: 2,
        },
        {
          data: this.timeSeriesData.predicted,
          label: 'Predicción del Modelo',
          borderColor: '#ff9800',
          borderDash: [5, 5],
          fill: false,
        },
      ],
    };
  }
}
