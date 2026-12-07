import { featureImportanceDescription } from '../../../../core/utils/chart-descriptions';
import { CommonModule } from '@angular/common';
import { Component, inject, Input, OnChanges, SimpleChanges } from '@angular/core';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { themeColor, withAlpha } from '../../../../core/theme/theme-colors';
import { ThemeService } from '../../../../core/theme/theme.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-feature-importance',
  standalone: true,
  imports: [CommonModule, BaseChartDirective],
  templateUrl: './lib-feature-importance.html',
  styleUrl: './lib-feature-importance.scss',
})
export class LibFeatureImportance implements OnChanges {
  @Input() featureData!: Record<string, number>;

  public chartData: ChartConfiguration<'bar'>['data'] | undefined;

  public chartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    plugins: {
      legend: { display: false },
      title: {
        display: true,
        text: 'Impacto de cada variable en la decisión del modelo',
        font: { size: 16 },
      },
    },
  };

  constructor() {
    // Redraw with the new colours when the user switches light / dark mode.
    inject(ThemeService)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.featureData && this._buildChart());
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['featureData'] && this.featureData) {
      this._buildChart();
    }
  }

  private _buildChart(): void {
    const labels = Object.keys(this.featureData);
    const dataValues = Object.values(this.featureData);

    this.chartData = {
      labels: labels,
      datasets: [
        {
          data: dataValues,
          label: 'Nivel de Importancia',
          backgroundColor: withAlpha(themeColor('chart-1'), 0.7),
          borderColor: themeColor('chart-1'),
          borderWidth: 1,
          borderRadius: 4,
        },
      ],
    };
  }

  /** Text alternative read by screen readers instead of the canvas. */
  get description(): string {
    return featureImportanceDescription(this.featureData);
  }
}
