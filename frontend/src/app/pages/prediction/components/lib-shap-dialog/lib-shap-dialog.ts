import { shapDescription } from '../../../../core/utils/chart-descriptions';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { ShapData, ShapExplanation } from '../../../../core/interfaces/prediction.interface';
import { themeColor } from '../../../../core/theme/theme-colors';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-shap-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, BaseChartDirective],
  templateUrl: './lib-shap-dialog.html',
  styleUrl: './lib-shap-dialog.scss',
})
export class LibShapDialog implements OnInit {
  public chartData: ChartConfiguration<'bar'>['data'] | undefined;
  public chartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => `Impacto: ${context.raw}`,
        },
      },
    },
    scales: {
      x: {
        title: { display: true, text: 'Impacto en la predicción (SHAP Value)' },
        grid: {
          color: (ctx) =>
            ctx.tick.value === 0 ? themeColor('chart-axis') : themeColor('chart-grid'),
        },
      },
    },
  };

  finalPrediction = 0;

  public dialogRef = inject<MatDialogRef<LibShapDialog>>(MatDialogRef);
  public data = inject<ShapData>(MAT_DIALOG_DATA);

  ngOnInit(): void {
    if (this.data && this.data.explanations) {
      this.buildChart();

      const totalContribution = this.data.explanations.reduce(
        (acc: number, curr: ShapExplanation) => acc + curr.contribution,
        0,
      );
      this.finalPrediction = this.data.baseValue + totalContribution;
    }
  }

  private buildChart(): void {
    const labels = this.data.explanations.map(
      (e: ShapExplanation) => `${e.feature} (${e.originalValue})`,
    );

    const dataValues = this.data.explanations.map((e: ShapExplanation) => e.contribution);

    const up = themeColor('chart-positive');
    const down = themeColor('chart-negative');
    const backgroundColors = dataValues.map((value: number) => (value > 0 ? up : down));

    this.chartData = {
      labels: labels,
      datasets: [
        {
          data: dataValues,
          backgroundColor: backgroundColors,
          borderWidth: 0,
          borderRadius: 4,
        },
      ],
    };
  }

  cerrar(): void {
    this.dialogRef.close();
  }

  /** Text alternative read by screen readers instead of the canvas. */
  get description(): string {
    return shapDescription(this.data?.explanations ?? []);
  }
}
