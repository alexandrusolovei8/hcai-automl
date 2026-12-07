import { LibTerm } from '../lib-term/lib-term';
import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { catchError, of } from 'rxjs';
import { GroupAnalysis, GroupRow } from '../../../core/interfaces/fairness.interface';
import { ExperimentsService } from '../../../core/services/experiments/experiments.service';
import {
  GAP_LABELS,
  gapLevel,
  GapLevel,
  pct,
  underrepresentedGroups,
  worstGroupSentence,
} from '../../../core/utils/fairness';
import { LibSourceBadge } from '../lib-source-badge/lib-source-badge';

/**
 * How the model does for each group of a column the user picks (test set), with
 * fairness metrics for binary classification and a way to retrain without it.
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-group-analysis',
  imports: [
    LibTerm,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    LibSourceBadge,
  ],
  templateUrl: './lib-group-analysis.html',
  styleUrl: './lib-group-analysis.scss',
})
export class LibGroupAnalysis implements OnChanges {
  @Input({ required: true }) projectId!: number;
  @Input({ required: true }) experimentId!: number;
  /** Columns already left out of this experiment: retraining without them makes no sense. */
  @Input() excludedColumns: string[] = [];
  @Input() canRetrain = true;
  @Output() retrainWithout = new EventEmitter<string>();

  private readonly _service = inject(ExperimentsService);
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _cdr = inject(ChangeDetectorRef);

  analysis: GroupAnalysis | null = null;
  selectedColumn: string | null = null;
  isLoading = false;
  hasError = false;

  readonly gapLabels = GAP_LABELS;

  get report() {
    return this.analysis?.report ?? null;
  }

  get isBinary(): boolean {
    return this.report?.positiveClass != null;
  }

  get sentence(): string | null {
    return this.report ? worstGroupSentence(this.report) : null;
  }

  get underrepresented(): string[] {
    return this.report ? underrepresentedGroups(this.report) : [];
  }

  get canRetrainWithout(): boolean {
    return (
      this.canRetrain &&
      this.selectedColumn !== null &&
      !this.excludedColumns.includes(this.selectedColumn)
    );
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['projectId'] || changes['experimentId']) {
      this.selectedColumn = null;
      this._load(null);
    }
  }

  isSuggested(column: string): boolean {
    return this.analysis?.suggested.includes(column) ?? false;
  }

  select(column: string): void {
    this.selectedColumn = column;
    this._load(column);
  }

  level(value: number): GapLevel {
    return gapLevel(value);
  }

  percent(value: number | null): string {
    return value === null ? '—' : pct(value);
  }

  metricValue(row: GroupRow): string {
    if (row.metric === null) return '—';
    return this.report?.metric === 'accuracy'
      ? pct(row.metric)
      : row.metric.toLocaleString('es-ES', { maximumFractionDigits: 2 });
  }

  rows(row: GroupRow, part: 'train' | 'test'): string {
    const count = part === 'train' ? row.trainRows : row.testRows;
    const share = part === 'train' ? row.trainShare : row.testShare;
    return `${count.toLocaleString('es-ES')} (${pct(share)})`;
  }

  private _load(column: string | null): void {
    this.isLoading = true;
    this.hasError = false;
    this._service
      .groups(this.projectId, this.experimentId, column ?? undefined)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe((analysis) => {
        this.isLoading = false;
        this.hasError = analysis === null;
        this.analysis = analysis;
        // High criticality: analyse the first likely-sensitive column straight away.
        if (analysis && !column && analysis.highCriticality && analysis.suggested.length > 0) {
          this.select(analysis.suggested[0]);
        }
        this._cdr.markForCheck();
      });
  }
}
