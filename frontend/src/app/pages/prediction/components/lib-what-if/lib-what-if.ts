import {
  Component,
  computed,
  DestroyRef,
  inject,
  Input,
  OnChanges,
  signal,
  SimpleChanges,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { catchError, debounceTime, of, Subject, Subscription } from 'rxjs';
import {
  InputField,
  ShapCost,
  ShapData,
  SinglePrediction,
} from '../../../../core/interfaces/prediction.interface';
import { AuthService } from '../../../../core/services/auth/auth.service';
import { PredictionService } from '../../../../core/services/prediction/prediction.service';
import { apiErrorMessage } from '../../../../core/utils/api-error';
import { formatDuration } from '../../../../core/utils/training-config';
import { formatValue, shapSentence } from '../../../../core/utils/shap-text';
import { LibShapChart } from '../../../../shared/components/charts/lib-shap-chart/lib-shap-chart';
import { LibSourceBadge } from '../../../../shared/components/lib-source-badge/lib-source-badge';
import { LibTerm } from '../../../../shared/components/lib-term/lib-term';

/** Fields shown before "Mostrar las demás". */
const VISIBLE_FIELDS = 12;
/** Pause after the last edit before asking for a new prediction. */
export const EDIT_PAUSE_MS = 600;

type Values = Record<string, unknown>;

/**
 * "¿Y si…?": a form with the inputs of the model. Each change gives a new
 * prediction at once and, when it arrives, the SHAP explanation of that case.
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-what-if',
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatSlideToggleModule,
    LibShapChart,
    LibSourceBadge,
    LibTerm,
  ],
  templateUrl: './lib-what-if.html',
  styleUrl: './lib-what-if.scss',
})
export class LibWhatIf implements OnChanges {
  private readonly _service = inject(PredictionService);
  private readonly _auth = inject(AuthService);
  private readonly _destroyRef = inject(DestroyRef);

  @Input({ required: true }) projectId!: number;
  /** Active experiment: a different one is a different model, so start over. */
  @Input() experimentId: number | null = null;
  /** Puts the variables that matter most first. */
  @Input() set importance(value: Record<string, number> | null) {
    this._importance.set(value ?? {});
  }
  private readonly _importance = signal<Record<string, number>>({});

  private readonly _fields = signal<InputField[]>([]);
  readonly values = signal<Values>({});
  readonly isLoadingForm = signal(false);
  readonly formError = signal<string | null>(null);
  readonly showAll = signal(false);

  readonly result = signal<SinglePrediction | null>(null);
  /** First answer of this session, to compare every change with it. */
  readonly initial = signal<SinglePrediction | null>(null);
  readonly isSimulating = signal(false);
  readonly error = signal<string | null>(null);

  readonly shap = signal<ShapData | null>(null);
  readonly isExplaining = signal(false);
  readonly explainError = signal<string | null>(null);
  readonly cost = signal<ShapCost | null>(null);

  private readonly _edits = new Subject<void>();
  private _requests = new Subscription();
  private _formRequest?: Subscription;
  private _loadedExperiment: number | null = null;

  readonly level = computed(() => this._auth.getUserExpLevel());
  readonly fields = computed(() => {
    const weight = this._importance();
    return [...this._fields()].sort((a, b) => (weight[b.name] ?? 0) - (weight[a.name] ?? 0));
  });
  readonly visibleFields = computed(() =>
    this.showAll() ? this.fields() : this.fields().slice(0, VISIBLE_FIELDS),
  );
  readonly hiddenCount = computed(() => this.fields().length - this.visibleFields().length);

  readonly predictionText = computed(() => this._text(this.result()));
  readonly probabilities = computed(() =>
    Object.entries(this.result()?.probabilities ?? {})
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5),
  );
  readonly comparison = computed(() => this._compare());
  readonly sentence = computed(() => {
    const shap = this.shap();
    return shap ? shapSentence(shap) : null;
  });
  readonly finalValue = computed(() => {
    const shap = this.shap();
    if (!shap) return 0;
    return shap.explanations.reduce((sum, e) => sum + e.contribution, shap.baseValue);
  });
  readonly formatValue = formatValue;

  constructor() {
    this._edits
      .pipe(debounceTime(EDIT_PAUSE_MS), takeUntilDestroyed())
      // The first prediction is asked for with the button; from then on it is live.
      .subscribe(() => this.initial() && this.simulate());
    this._destroyRef.onDestroy(() => {
      this._requests.unsubscribe();
      this._formRequest?.unsubscribe();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    // The id is null while the page loads the metrics: that is not another model.
    const known = this._loadedExperiment;
    const modelChanged =
      known !== null && this.experimentId !== null && this.experimentId !== known;
    if (changes['projectId'] || modelChanged) {
      this._loadedExperiment = this.experimentId;
      this._loadForm();
    } else if (this.experimentId !== null) {
      this._loadedExperiment = this.experimentId;
    }
  }

  setValue(name: string, value: unknown): void {
    this.values.update((values) => ({ ...values, [name]: value }));
    this._edits.next();
  }

  reset(): void {
    this.values.set(this._defaults(this._fields()));
    this._edits.next();
  }

  simulate(): void {
    this._startOver();
    this.isSimulating.set(true);
    this.error.set(null);
    this._requests.add(
      this._service.predictOne(this.projectId, this.values()).subscribe({
        next: (result) => {
          this.isSimulating.set(false);
          this.result.set(result);
          if (!this.initial()) this.initial.set(result);
          this._explainIfQuick(result);
        },
        error: (error) => {
          this.isSimulating.set(false);
          this.result.set(null);
          this.error.set(apiErrorMessage(error, 'No se pudo calcular la predicción.'));
        },
      }),
    );
  }

  explain(): void {
    const result = this.result();
    if (!result || this.isExplaining()) return;
    this.isExplaining.set(true);
    this.explainError.set(null);
    this._requests.add(
      this._service.getShapExplanation(this.projectId, result.originalData).subscribe({
        next: (shap) => {
          this.isExplaining.set(false);
          this.shap.set(shap);
        },
        error: (error) => {
          this.isExplaining.set(false);
          this.explainError.set(
            apiErrorMessage(error, 'No se pudo calcular la explicación de este caso.'),
          );
        },
      }),
    );
  }

  get estimateText(): string {
    const seconds = this.cost()?.estimatedSeconds;
    return seconds ? `unos ${formatDuration(seconds)}` : 'un rato';
  }

  rangeHint(field: InputField): string {
    if (field.kind !== 'numeric' || field.min === null || field.max === null) return '';
    return `Visto al entrenar: de ${formatValue(field.min)} a ${formatValue(field.max)}`;
  }

  percent(value: number): string {
    return `${(value * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`;
  }

  private _loadForm(): void {
    this._startOver();
    this._fields.set([]);
    this.result.set(null);
    this.initial.set(null);
    this.cost.set(null);
    this.error.set(null);
    this.formError.set(null);
    this.showAll.set(false);
    this.isSimulating.set(false);
    this.isLoadingForm.set(true);
    this._formRequest?.unsubscribe();
    this._formRequest = this._service.getInputSchema(this.projectId).subscribe({
      next: (fields) => {
        this._fields.set(fields);
        this.values.set(this._defaults(fields));
        this.isLoadingForm.set(false);
      },
      error: (error) => {
        this.isLoadingForm.set(false);
        this.formError.set(apiErrorMessage(error, 'No se pudo preparar el simulador.'));
      },
    });
  }

  /** Forget the requests in flight and the explanation of the previous case. */
  private _startOver(): void {
    this._requests.unsubscribe();
    this._requests = new Subscription();
    this.shap.set(null);
    this.isExplaining.set(false);
    this.explainError.set(null);
  }

  /** Explain without being asked, unless it would keep the server busy for long. */
  private _explainIfQuick(result: SinglePrediction): void {
    const decide = (cost: ShapCost | null) => {
      if (!cost?.slow && this.result() === result) this.explain();
    };
    const known = this.cost();
    if (known && !known.slow) {
      decide(known);
      return;
    }
    this.isExplaining.set(true);
    this._requests.add(
      this._service
        .getShapCost(this.projectId)
        .pipe(catchError(() => of(null)))
        .subscribe((cost) => {
          this.cost.set(cost);
          this.isExplaining.set(false);
          decide(cost);
        }),
    );
  }

  private _defaults(fields: InputField[]): Values {
    return Object.fromEntries(fields.map((field) => [field.name, field.default]));
  }

  /** Regression answers come as text ("206434.65625"): show them as numbers. */
  private _text(result: SinglePrediction | null): string {
    if (!result) return '';
    const isNumber = !result.probabilities && Number.isFinite(Number(result.prediction));
    return isNumber ? formatValue(Number(result.prediction)) : result.prediction;
  }

  private _compare(): string | null {
    const now = this.result();
    const before = this.initial();
    if (!now || !before || now === before) return null;

    if (now.probabilities && before.probabilities) {
      const change =
        ((now.probabilities[now.prediction] ?? 0) - (before.probabilities[now.prediction] ?? 0)) *
        100;
      if (now.prediction !== before.prediction) {
        return `Al empezar, el resultado era «${before.prediction}».`;
      }
      if (Math.abs(change) < 0.1) return 'Igual que al empezar.';
      return `${change > 0 ? '+' : '−'}${formatValue(Math.abs(change), 1)} puntos de confianza respecto al inicio.`;
    }

    const difference = Number(now.prediction) - Number(before.prediction);
    if (!Number.isFinite(difference)) return null;
    if (difference === 0) return 'Igual que al empezar.';
    const base = Math.abs(Number(before.prediction));
    const relative = base
      ? ` (${difference > 0 ? '+' : '−'}${formatValue((Math.abs(difference) / base) * 100, 1)} %)`
      : '';
    return `${difference > 0 ? '+' : '−'}${formatValue(Math.abs(difference))}${relative} respecto al inicio.`;
  }
}
