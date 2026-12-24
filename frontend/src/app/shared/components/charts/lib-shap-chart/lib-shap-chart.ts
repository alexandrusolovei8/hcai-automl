import { Component, inject, Input, OnChanges } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { ShapData } from '../../../../core/interfaces/prediction.interface';
import { themeColor } from '../../../../core/theme/theme-colors';
import { ThemeService } from '../../../../core/theme/theme.service';
import { barChartHeight } from '../../../../core/utils/bar-chart';
import { shapDescription } from '../../../../core/utils/chart-descriptions';
import { formatValue, topContributions } from '../../../../core/utils/shap-text';

const MAX_BARS = 20;
const MAX_LABEL = 38;

/** How each variable pushed one prediction up or down (SHAP values). */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-shap-chart',
  imports: [BaseChartDirective],
  templateUrl: './lib-shap-chart.html',
  styleUrl: './lib-shap-chart.scss',
})
export class LibShapChart implements OnChanges {
  @Input({ required: true }) shap!: ShapData;

  chartData: ChartConfiguration<'bar'>['data'] | undefined;
  height = barChartHeight(0);

  readonly chartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    animation: { duration: 250 },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: { label: (context) => `Impacto: ${formatValue(context.raw, 4)}` },
      },
    },
    scales: {
      y: { ticks: { autoSkip: false } },
      x: {
        title: { display: true, text: 'Impacto en la predicción (valor SHAP)' },
        grid: {
          color: (context) =>
            context.tick.value === 0 ? themeColor('chart-axis') : themeColor('chart-grid'),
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
    const bars = topContributions(this.shap?.explanations ?? [], MAX_BARS);
    this.height = barChartHeight(bars.length);
    this.chartData = {
      labels: bars.map((bar) => {
        const label =
          bar.originalValue === null
            ? bar.feature
            : `${bar.feature} (${formatValue(bar.originalValue)})`;
        return label.length > MAX_LABEL ? `${label.slice(0, MAX_LABEL - 1)}…` : label;
      }),
      datasets: [
        {
          data: bars.map((bar) => bar.contribution),
          backgroundColor: bars.map((bar) =>
            themeColor(bar.contribution > 0 ? 'chart-positive' : 'chart-negative'),
          ),
          borderWidth: 0,
          borderRadius: 4,
          maxBarThickness: 22,
        },
      ],
    };
  }

  /** Text alternative read by screen readers instead of the canvas. */
  get description(): string {
    return shapDescription(this.shap?.explanations ?? []);
  }

  get upLabel(): string {
    return this.shap.explainedClass ? `A favor de «${this.shap.explainedClass}»` : 'Sube';
  }

  get downLabel(): string {
    return this.shap.explainedClass ? `En contra de «${this.shap.explainedClass}»` : 'Baja';
  }
}
