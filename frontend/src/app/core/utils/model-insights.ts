import { LeaderboardRow, MainMetric, TrainingConfig } from '../interfaces/experiment.interface';
import { EvaluationSet, MetricsResponse } from '../interfaces/prediction.interface';
import { metricLabel } from './training-config';

// ---------------------------------------------------------------------------
// Source badges: everything the model produces is marked as AI-generated;
// everything else says where it comes from.
// ---------------------------------------------------------------------------

export type SourceKind = 'ai' | 'user' | 'openml';

export interface SourceBadge {
  kind: SourceKind;
  label: string;
  icon: string;
  description: string;
}

export function sourceBadge(kind: SourceKind, openmlTaskId?: number | null): SourceBadge {
  switch (kind) {
    case 'ai':
      return {
        kind,
        label: 'Generado por IA',
        icon: 'auto_awesome',
        description:
          'Lo ha calculado el modelo de aprendizaje automático a partir de los datos. Puede equivocarse: revísalo antes de tomar decisiones.',
      };
    case 'openml':
      return {
        kind,
        label: 'OpenML',
        icon: 'public',
        description: openmlTaskId
          ? `Viene de la tarea ${openmlTaskId} de OpenML, un repositorio público de datasets.`
          : 'Viene de OpenML, un repositorio público de datasets.',
      };
    default:
      return {
        kind: 'user',
        label: 'Tus datos',
        icon: 'person',
        description: 'Viene de los datos o descripciones que has introducido tú.',
      };
  }
}

/** Data and descriptions come from OpenML for OpenML projects, otherwise from the user. */
export function dataSourceKind(openmlTaskId: number | null | undefined): SourceKind {
  return openmlTaskId ? 'openml' : 'user';
}

// ---------------------------------------------------------------------------
// Model names
// ---------------------------------------------------------------------------

const MODEL_NAME_PATTERNS: [RegExp, string][] = [
  [/^WeightedEnsemble/i, 'Combinación de varios modelos (ensemble)'],
  [/^LightGBM/i, 'LightGBM (árboles potenciados)'],
  [/^CatBoost/i, 'CatBoost (árboles potenciados)'],
  [/^XGBoost/i, 'XGBoost (árboles potenciados)'],
  [/^RandomForest/i, 'Random Forest'],
  [/^ExtraTrees/i, 'Extra Trees'],
  [/^NeuralNetTorch/i, 'Red neuronal (PyTorch)'],
  [/^NeuralNetFastAI/i, 'Red neuronal (fastai)'],
  [/^KNeighbors/i, 'k vecinos más cercanos'],
  [/^LinearModel/i, 'Modelo lineal'],
  [/^(Naive|SeasonalNaive)/i, 'Modelo ingenuo (repite valores pasados)'],
  [/^(AutoETS|ETS)/i, 'Suavizado exponencial (ETS)'],
  [/^(AutoARIMA|ARIMA)/i, 'ARIMA'],
  [/^Theta/i, 'Theta'],
  [/^(RecursiveTabular|DirectTabular)/i, 'Modelo tabular para series'],
  [/^Chronos/i, 'Chronos (modelo preentrenado)'],
  [/^(DeepAR|TemporalFusionTransformer|PatchTST|TiDE)/i, 'Red neuronal para series'],
];

/** Plain-language family of an AutoGluon model name ("LightGBM_BAG_L1" → "LightGBM …"). */
export function modelFamilyName(model: string | null | undefined): string {
  if (!model) return 'Desconocido';
  const match = MODEL_NAME_PATTERNS.find(([pattern]) => pattern.test(model));
  return match ? match[1] : model;
}

// ---------------------------------------------------------------------------
// Leaderboard ("top models" of one training run)
// ---------------------------------------------------------------------------

const ERROR_METRIC = /error|loss|^(rmse|mae|mape|smape|mase|wql|rmsle|mse)$/i;

/** True when a lower value is better (AutoGluon negates these in its scores). */
export function isErrorMetric(metric: string | null | undefined): boolean {
  return !!metric && ERROR_METRIC.test(metric);
}

export interface RankedModel {
  rank: number;
  model: string;
  family: string;
  /** Test value in the metric's own units (errors positive). */
  testValue: number | null;
  validationValue: number | null;
  /** 0–100, longest bar for the best test value among the rows shown. */
  barPercent: number;
  isChosen: boolean;
  fitSeconds: number | null;
  predictSeconds: number | null;
}

/**
 * Models in AutoGluon's order (validation score, which is how it picks), with
 * their test score for display. Never re-ranked by test score: that would use
 * the test set to choose a model.
 */
export function rankModels(
  leaderboard: LeaderboardRow[],
  chosenModel: string | null,
  limit?: number,
): RankedModel[] {
  const metric = leaderboard.find((row) => row.evalMetric)?.evalMetric ?? null;
  const sign = isErrorMetric(metric) ? -1 : 1;
  const toValue = (score: number | null) => (score === null ? null : score * sign);

  const ordered = [...leaderboard]
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const va = a.row.scoreVal ?? -Infinity;
      const vb = b.row.scoreVal ?? -Infinity;
      return vb - va || a.index - b.index;
    })
    .map(({ row }) => row)
    .slice(0, limit ?? leaderboard.length);

  const testValues = ordered
    .map((row) => toValue(row.scoreTest))
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const best = sign > 0 ? Math.max(...testValues) : Math.min(...testValues);

  return ordered.map((row, index) => {
    const testValue = toValue(row.scoreTest);
    let barPercent = 0;
    if (testValue !== null && Number.isFinite(best) && testValues.length > 0) {
      barPercent =
        sign > 0
          ? best > 0
            ? (testValue / best) * 100
            : 0
          : testValue > 0
            ? (best / testValue) * 100
            : 100;
    }
    return {
      rank: index + 1,
      model: row.model,
      family: modelFamilyName(row.model),
      testValue,
      validationValue: toValue(row.scoreVal),
      barPercent: Math.max(0, Math.min(100, Math.round(barPercent))),
      isChosen: row.model === chosenModel,
      fitSeconds: row.fitTime,
      predictSeconds: row.predTimeTest,
    };
  });
}

// ---------------------------------------------------------------------------
// Comparing experiments
// ---------------------------------------------------------------------------

export interface ComparableExperiment {
  id: number;
  mainMetric: MainMetric | null;
  predictionSeconds: number | null;
  config: TrainingConfig;
  evaluation?: EvaluationSet | null;
}

const BOUNDED_METRICS = new Set(['accuracy', 'roc_auc', 'r2', 'balanced_accuracy', 'f1']);

const formatNumber = (value: number, digits = 1): string =>
  value.toLocaleString('es-ES', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

const name = (e: ComparableExperiment) => `el experimento ${e.id}`;

/** How much better `a` is than `b` in their main metric, in words. Null if equal. */
function metricGap(a: ComparableExperiment, b: ComparableExperiment): string | null {
  const ma = a.mainMetric!;
  const mb = b.mainMetric!;
  const label = metricLabel(ma.metric);
  if (BOUNDED_METRICS.has(ma.metric)) {
    const points = Math.abs(ma.value - mb.value) * 100;
    if (points < 0.5) return null;
    return `${formatNumber(points)} puntos más de ${label}`;
  }
  const base = Math.abs(mb.value);
  if (base === 0) return null;
  const relative = (Math.abs(ma.value - mb.value) / base) * 100;
  if (relative < 1) return null;
  return ma.higher_is_better
    ? `un ${formatNumber(relative, 0)} % más de ${label}`
    : `un error (${label}) un ${formatNumber(relative, 0)} % menor`;
}

function speedClause(best: ComparableExperiment, others: ComparableExperiment[]): string {
  if (best.predictionSeconds === null || best.predictionSeconds <= 0) return '';
  const known = others.filter((o) => o.predictionSeconds !== null && o.predictionSeconds > 0);
  if (known.length === 0) return '';
  const fastest = known.reduce((a, b) => (a.predictionSeconds! <= b.predictionSeconds! ? a : b));
  const slowest = known.reduce((a, b) => (a.predictionSeconds! >= b.predictionSeconds! ? a : b));
  const slower = best.predictionSeconds / fastest.predictionSeconds!;
  if (slower >= 1.5) {
    return `, pero tarda ${formatNumber(slower)}× más en predecir que ${name(fastest)}`;
  }
  const faster = slowest.predictionSeconds! / best.predictionSeconds;
  if (faster >= 1.5) {
    return ` y además predice ${formatNumber(faster)}× más rápido que ${name(slowest)}`;
  }
  return ', con una velocidad de predicción parecida';
}

function fastestClause(experiments: ComparableExperiment[]): string {
  const known = experiments.filter((e) => e.predictionSeconds !== null && e.predictionSeconds > 0);
  if (known.length < 2) return '';
  const fastest = known.reduce((a, b) => (a.predictionSeconds! <= b.predictionSeconds! ? a : b));
  const slowest = known.reduce((a, b) => (a.predictionSeconds! >= b.predictionSeconds! ? a : b));
  const ratio = slowest.predictionSeconds! / fastest.predictionSeconds!;
  return ratio >= 1.5
    ? `; ${name(fastest)} predice ${formatNumber(ratio)}× más rápido que ${name(slowest)}`
    : '';
}

/**
 * One sentence comparing 2–3 experiments from their numbers, e.g. "El
 * experimento 5 es el mejor: 3,1 puntos más de AUC ROC que el experimento 2,
 * pero tarda 4× más en predecir que el experimento 2."
 */
export function comparisonSentence(experiments: ComparableExperiment[]): string | null {
  const scored = experiments.filter((e) => e.mainMetric !== null);
  if (scored.length < 2) return null;
  const metric = scored[0].mainMetric!.metric;
  if (scored.some((e) => e.mainMetric!.metric !== metric)) {
    return 'Estos experimentos no se miden con la misma métrica, así que no se pueden ordenar entre sí.';
  }

  const higherIsBetter = scored[0].mainMetric!.higher_is_better;
  const sorted = [...scored].sort((a, b) =>
    higherIsBetter
      ? b.mainMetric!.value - a.mainMetric!.value
      : a.mainMetric!.value - b.mainMetric!.value,
  );
  const [best, ...others] = sorted;
  const gaps = others.map((other) => ({ other, gap: metricGap(best, other) }));

  if (gaps.every((g) => g.gap === null)) {
    return `Todos rinden prácticamente igual en ${metricLabel(metric)}${fastestClause(sorted)}.`;
  }

  const parts = gaps.map(({ other, gap }) =>
    gap ? `${gap} que ${name(other)}` : `prácticamente lo mismo que ${name(other)}`,
  );
  const listed =
    parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
  const subject = name(best).replace(/^el/, 'El');
  return `${subject} es el mejor: ${listed}${speedClause(best, others)}.`;
}

/**
 * Says why the numbers may not be comparable: a different test set (source,
 * size or seed of the split) means each model was graded on different rows.
 */
export function comparabilityWarning(experiments: ComparableExperiment[]): string | null {
  if (experiments.length < 2) return null;
  const sources = new Set(experiments.map((e) => e.evaluation?.source ?? 'desconocido'));
  if (sources.size > 1) {
    return 'Estos experimentos se evaluaron con conjuntos de test distintos, así que la comparación es orientativa.';
  }
  const source = [...sources][0];
  if (source === 'holdout') {
    const splits = new Set(experiments.map((e) => `${e.config.seed}|${e.config.testSize}`));
    if (splits.size > 1) {
      return 'La semilla o el % de test cambian entre estos experimentos: cada uno se evaluó con filas distintas y la comparación es orientativa. Para comparar de forma justa, usa la misma semilla y el mismo % de test.';
    }
    // Same seed, but older versions of the app split the rows in another way.
    if (new Set(experiments.map((e) => e.evaluation?.stratified ?? false)).size > 1) {
      return 'Estos experimentos se entrenaron con versiones distintas de la aplicación, que separan el conjunto de test de otra forma: la comparación es orientativa. Entrena otra vez el más antiguo para compararlos de forma justa.';
    }
  }
  if (source === 'last_steps') {
    const horizons = new Set(experiments.map((e) => e.evaluation?.predictionLength ?? null));
    if (horizons.size > 1) {
      return 'Estos experimentos predicen horizontes distintos, así que sus errores no son directamente comparables.';
    }
  }
  return null;
}

export interface ImportanceRow {
  feature: string;
  values: (number | null)[];
  /** Largest minus smallest value: how much the experiments disagree. */
  spread: number;
}

/** Features of several experiments side by side, the ones they disagree on most first. */
export function featureImportanceDiff(
  importances: Record<string, number>[],
  limit = 10,
): ImportanceRow[] {
  const features = new Set(importances.flatMap((imp) => Object.keys(imp)));
  const rows = [...features].map((feature) => {
    const values = importances.map((imp) => (feature in imp ? imp[feature] : null));
    const known = values.filter((v): v is number => v !== null);
    const spread = known.length > 1 ? Math.max(...known) - Math.min(...known) : 0;
    return { feature, values, spread };
  });
  const maxImportance = (row: ImportanceRow) =>
    Math.max(...row.values.map((v) => Math.abs(v ?? 0)));
  return rows
    .sort((a, b) => b.spread - a.spread || maxImportance(b) - maxImportance(a))
    .slice(0, limit);
}

export interface MetricRow {
  label: string;
  values: (string | null)[];
  /** Index of the best experiment for this row, or null if there is no clear winner. */
  bestIndex: number | null;
}

const COMPARED_METRICS: { key: keyof MetricsResponse; label: string; higherIsBetter: boolean }[] = [
  { key: 'accuracy', label: 'Exactitud (accuracy)', higherIsBetter: true },
  { key: 'rocAuc', label: 'AUC ROC', higherIsBetter: true },
  { key: 'r2', label: 'R²', higherIsBetter: true },
  { key: 'rmse', label: 'RMSE', higherIsBetter: false },
  { key: 'mae', label: 'MAE', higherIsBetter: false },
  { key: 'mape', label: 'MAPE', higherIsBetter: false },
];

/**
 * Test metrics of several experiments, one row per metric any of them has.
 * The best value of a row is marked only when at least two experiments have it.
 */
export function comparisonMetricRows(metrics: (MetricsResponse | null)[]): MetricRow[] {
  return COMPARED_METRICS.flatMap(({ key, label, higherIsBetter }) => {
    const raw = metrics.map((m) => {
      const value = m?.[key];
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    });
    const known = raw.filter((v): v is number => v !== null);
    if (known.length === 0) return [];
    let bestIndex: number | null = null;
    if (known.length > 1) {
      const best = higherIsBetter ? Math.max(...known) : Math.min(...known);
      const winners = raw.filter((v) => v === best).length;
      bestIndex = winners === 1 ? raw.indexOf(best) : null;
    }
    return [
      {
        label,
        values: raw.map((v) =>
          v === null ? null : v.toLocaleString('es-ES', { maximumFractionDigits: 3 }),
        ),
        bestIndex,
      },
    ];
  });
}
