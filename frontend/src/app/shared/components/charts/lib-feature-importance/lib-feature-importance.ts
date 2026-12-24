import { barChartHeight } from '../../../../core/utils/bar-chart';
import { featureImportanceDescription } from '../../../../core/utils/chart-descriptions';
import { CommonModule } from '@angular/common';
import { Component, inject, Input, OnChanges, SimpleChanges } from '@angular/core';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { themeColor, withAlpha } from '../../../../core/theme/theme-colors';
import { ThemeService } from '../../../../core/theme/theme.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Bars drawn at most: beyond this the rest barely matter. */
export const MAX_FEATURES = 30;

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

  height = barChartHeight(0);
  hiddenFeatures = 0;

  public chartData: ChartConfiguration<'bar'>['data'] | undefined;

  public chartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    // Every bar keeps its name, however many there are.
    scales: { y: { ticks: { autoSkip: false } } },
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
    const ranked = Object.entries(this.featureData).sort((a, b) => b[1] - a[1]);
    const shown = ranked.slice(0, MAX_FEATURES);
    const labels = shown.map(([name]) => name);
    const dataValues = shown.map(([, value]) => value);
    this.height = barChartHeight(shown.length);
    this.hiddenFeatures = ranked.length - shown.length;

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
