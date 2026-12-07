/* eslint-disable @angular-eslint/component-selector */
import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MetricsResponse } from '../../../../core/interfaces/prediction.interface';

@Component({
  selector: 'lib-metrics',
  standalone: true,
  imports: [MatIconModule, CommonModule],
  templateUrl: './lib-metrics.html',
  styleUrl: './lib-metrics.scss',
})
export class LibMetrics {
  @Input() problemType: string | undefined = '';
  @Input() metricsData: MetricsResponse = {};
  @Input() isExpertUser = false;
}
