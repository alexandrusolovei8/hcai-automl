import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ColumnDefinition } from '../../../../core/interfaces/column-def.interface';
import {
  ModelFamily,
  Presets,
  ProblemKind,
  TrainingConfig,
  TrainingOptions,
} from '../../../../core/interfaces/experiment.interface';
import {
  ConfigContext,
  formatDuration,
  metricLabel,
  MODEL_FAMILY_LABELS,
  PRESET_INFO,
  TIME_LIMIT_CHOICES,
  trainingConfigWarnings,
} from '../../../../core/utils/training-config';

const TEST_SIZE_CHOICES = [0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5];

/**
 * Training configuration in two layers: quality and time for everyone, the
 * rest under "Opciones avanzadas" (open by default for expert users).
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-training-config',
  imports: [
    FormsModule,
    MatCheckboxModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './lib-training-config.html',
  styleUrl: './lib-training-config.scss',
})
export class LibTrainingConfig {
  @Input({ required: true }) config!: TrainingConfig;
  @Input() options: TrainingOptions | null = null;
  /** 'classification', 'regression', 'time_series' or the trained type (binary, …). */
  @Input() problemType: string | null = null;
  @Input() columns: ColumnDefinition[] = [];
  /** False when the test set comes from a second file or from OpenML. */
  @Input() usesHoldout = true;
  @Input() isExpertUser = false;

  @Output() configChange = new EventEmitter<TrainingConfig>();

  readonly presetInfo = PRESET_INFO;
  readonly familyLabels = MODEL_FAMILY_LABELS;
  readonly testSizeChoices = TEST_SIZE_CHOICES;
  readonly formatDuration = formatDuration;
  readonly metricLabel = metricLabel;

  get isTimeSeries(): boolean {
    return this.problemType === 'time_series';
  }

  get presets(): Presets[] {
    if (!this.options) return Object.keys(PRESET_INFO) as Presets[];
    return this.isTimeSeries ? this.options.timeSeriesPresets : this.options.presets;
  }

  get defaultTimeLimit(): number {
    if (!this.options) return this.isTimeSeries ? 200 : 120;
    return this.isTimeSeries
      ? this.options.defaultTimeLimit.timeSeries
      : this.options.defaultTimeLimit.tabular;
  }

  get timeLimitChoices(): number[] {
    return [...new Set([...TIME_LIMIT_CHOICES, this.defaultTimeLimit])].sort((a, b) => a - b);
  }

  get problemKinds(): ProblemKind[] {
    switch (this.problemType) {
      case 'time_series':
      case 'binary':
      case 'multiclass':
      case 'regression':
        return [this.problemType];
      case 'classification':
        return ['binary', 'multiclass'];
      default:
        return ['binary', 'multiclass', 'regression'];
    }
  }

  get evalMetrics(): string[] {
    if (!this.options) return [];
    const metrics = this.problemKinds.flatMap((kind) => this.options!.evalMetrics[kind] ?? []);
    return [...new Set(metrics)];
  }

  get showsClassificationMetricHint(): boolean {
    return this.problemType === 'classification';
  }

  get modelFamilies(): ModelFamily[] {
    return this.options?.modelFamilies ?? (Object.keys(MODEL_FAMILY_LABELS) as ModelFamily[]);
  }

  /** Columns that are neither target, time nor id. */
  get excludableColumns(): string[] {
    return this.columns
      .filter((c) => !c.isTarget && !c.isTimeColumn && !c.isIdColumn)
      .map((c) => c.columnName);
  }

  get warnings(): string[] {
    const ctx: ConfigContext = {
      isTimeSeries: this.isTimeSeries,
      defaultTimeLimit: this.defaultTimeLimit,
      modelFamilies: this.modelFamilies,
      featureCount: this.excludableColumns.length,
      usesHoldout: this.usesHoldout,
    };
    return trainingConfigWarnings(this.config, ctx);
  }

  percent(fraction: number): number {
    return Math.round(fraction * 100);
  }

  update(changes: Partial<TrainingConfig>): void {
    this.configChange.emit({ ...this.config, ...changes });
  }

  isFamilyExcluded(family: ModelFamily): boolean {
    return this.config.excludedModelTypes.includes(family);
  }

  toggleFamily(family: ModelFamily, use: boolean): void {
    const excluded = use
      ? this.config.excludedModelTypes.filter((f) => f !== family)
      : [...this.config.excludedModelTypes, family];
    this.update({ excludedModelTypes: excluded });
  }

  onSeedChange(value: string | number | null): void {
    const seed = Number(value);
    if (Number.isInteger(seed) && seed >= 0) {
      this.update({ seed });
    }
  }

  onPredictionLengthChange(value: string | number | null): void {
    if (value === null || value === '') {
      this.update({ predictionLength: null });
      return;
    }
    const length = Number(value);
    if (Number.isInteger(length) && length >= 1 && length <= 24) {
      this.update({ predictionLength: length });
    }
  }
}
