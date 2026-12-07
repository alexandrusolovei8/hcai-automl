import { Component, inject, Input, OnChanges } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { seriesColors, themeColor } from '../../../../core/theme/theme-colors';
import { ThemeService } from '../../../../core/theme/theme.service';

export interface RocSeries {
  label: string;
  auc: number | null;
  fpr: number[];
  tpr: number[];
}

/** ROC curves of several experiments on one chart. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-roc-compare',
  imports: [BaseChartDirective],
  template: `
    <div class="roc-compare" role="img" [attr.aria-label]="ariaLabel">
      @if (chartData) {
        <canvas baseChart [data]="chartData" [options]="chartOptions" [type]="'line'"></canvas>
      }
    </div>
  `,
  styles: `
    .roc-compare {
      position: relative;
      height: 320px;
      width: 100%;
    }
  `,
})
export class LibRocCompare implements OnChanges {
  @Input() series: RocSeries[] = [];

  chartData: ChartConfiguration<'line'>['data'] | undefined;

  readonly chartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    elements: { point: { radius: 0 } },
    scales: {
      x: {
        type: 'linear',
        min: 0,
        max: 1,
        title: { display: true, text: 'Tasa de falsos positivos (FPR)' },
      },
      y: { min: 0, max: 1, title: { display: true, text: 'Tasa de verdaderos positivos (TPR)' } },
    },
    plugins: { legend: { display: true, position: 'bottom' } },
  };

  get ariaLabel(): string {
    const parts = this.series.map((s) => `${s.label}: AUC ${this._auc(s.auc)}`);
    return `Curvas ROC superpuestas. ${parts.join('; ')}.`;
  }

  constructor() {
    // Redraw with the new colours when the user switches light / dark mode.
    inject(ThemeService)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.ngOnChanges());
  }

  ngOnChanges(): void {
    const usable = this.series.filter((s) => s.fpr.length > 0);
    if (usable.length === 0) {
      this.chartData = undefined;
      return;
    }
    const colors = seriesColors();
    this.chartData = {
      datasets: [
        ...usable.map((s, index) => ({
          data: s.fpr.map((x, i) => ({ x, y: s.tpr[i] })),
          label: `${s.label} (AUC = ${this._auc(s.auc)})`,
          borderColor: colors[index % colors.length],
          backgroundColor: colors[index % colors.length],
          borderDash: index === 1 ? [8, 4] : index === 2 ? [2, 3] : [],
          borderWidth: 2,
          fill: false,
          tension: 0,
        })),
        {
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

  private _auc(value: number | null): string {
    return value === null ? '–' : value.toLocaleString('es-ES', { maximumFractionDigits: 3 });
  }
}
