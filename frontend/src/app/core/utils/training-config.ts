import {
  ModelFamily,
  Presets,
  TrainingConfig,
  TrainingProgress,
  TrainingStage,
} from '../interfaces/experiment.interface';

export interface PresetInfo {
  label: string;
  effect: string;
}

export const PRESET_INFO: Record<Presets, PresetInfo> = {
  medium_quality: {
    label: 'Media (rápida)',
    effect: 'Buena precisión en pocos minutos y predicciones rápidas. Recomendada para empezar.',
  },
  good_quality: {
    label: 'Buena',
    effect:
      'Combina varios modelos por capas (apilado): suele ser más precisa, pero necesita más tiempo y predice algo más lento.',
  },
  high_quality: {
    label: 'Alta',
    effect:
      'Usa configuraciones probadas en muchos datasets. Más precisa, necesita 10 minutos o más y predice más lento.',
  },
  best_quality: {
    label: 'Máxima',
    effect:
      'La mayor precisión posible: tarda mucho y el modelo ocupa bastante más. Úsala para el resultado final.',
  },
};

export const MODEL_FAMILY_LABELS: Record<ModelFamily, string> = {
  GBM: 'LightGBM (árboles potenciados)',
  CAT: 'CatBoost (árboles potenciados)',
  XGB: 'XGBoost (árboles potenciados)',
  RF: 'Random Forest',
  XT: 'Extra Trees',
  NN_TORCH: 'Red neuronal (PyTorch)',
  FASTAI: 'Red neuronal (fastai)',
};

export const METRIC_LABELS: Record<string, string> = {
  accuracy: 'Exactitud (accuracy)',
  balanced_accuracy: 'Exactitud equilibrada',
  roc_auc: 'AUC ROC',
  f1: 'F1',
  f1_macro: 'F1 macro',
  f1_weighted: 'F1 ponderado',
  precision: 'Precisión',
  recall: 'Sensibilidad (recall)',
  log_loss: 'Log loss',
  mcc: 'Coeficiente de Matthews',
  root_mean_squared_error: 'RMSE',
  mean_absolute_error: 'MAE',
  median_absolute_error: 'Error absoluto mediano',
  mean_absolute_percentage_error: 'MAPE',
  r2: 'R²',
  rmse: 'RMSE',
  RMSE: 'RMSE',
  MAE: 'MAE',
  MAPE: 'MAPE',
  SMAPE: 'sMAPE',
  MASE: 'MASE',
  WQL: 'WQL (cuantiles)',
};

export const TIME_LIMIT_CHOICES = [60, 120, 300, 600, 1800, 3600];

const STAGE_LABELS: Record<TrainingStage, string> = {
  preprocessing: 'Preparando los datos',
  fitting: 'Entrenando modelos',
  ensembling: 'Combinando los mejores modelos',
  metrics: 'Calculando las métricas con el conjunto de test',
};

export const STATUS_LABELS: Record<string, string> = {
  pending: 'En cola',
  training: 'Entrenando',
  ready: 'Terminado',
  failed: 'Falló',
  cancelled: 'Cancelado',
};

export function metricLabel(metric: string | null | undefined): string {
  if (!metric) return 'Por defecto';
  return METRIC_LABELS[metric] ?? metric;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '';
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes === 0) return `${rest} s`;
  if (rest === 0) return `${minutes} min`;
  return `${minutes} min ${rest} s`;
}

export interface ConfigContext {
  isTimeSeries: boolean;
  defaultTimeLimit: number;
  /** Families AutoGluon can use; excluding all of them leaves nothing to train. */
  modelFamilies: ModelFamily[];
  /** Columns the user may exclude (not target, time or id columns). */
  featureCount: number;
  /** False when the test set comes from a second file or OpenML. */
  usesHoldout: boolean;
}

/** Warnings for risky combinations: each says what happens and what to do. */
export function trainingConfigWarnings(config: TrainingConfig, ctx: ConfigContext): string[] {
  const warnings: string[] = [];
  const timeLimit = config.timeLimit ?? ctx.defaultTimeLimit;

  const minimumTime: Partial<Record<Presets, number>> = ctx.isTimeSeries
    ? { high_quality: 600, best_quality: 900 }
    : { good_quality: 300, high_quality: 600, best_quality: 900 };
  const needed = minimumTime[config.presets];
  if (needed && timeLimit < needed) {
    warnings.push(
      `Con calidad ${PRESET_INFO[config.presets].label.toLowerCase()} y solo ` +
        `${formatDuration(timeLimit)}, AutoGluon no llega a entrenar todos sus modelos y ` +
        `el resultado puede ser peor que con calidad media. Sube el tiempo a ` +
        `${formatDuration(needed)} o más, o usa calidad media.`,
    );
  }

  if (!ctx.isTimeSeries && ctx.modelFamilies.length > 0) {
    const remaining = ctx.modelFamilies.filter((f) => !config.excludedModelTypes.includes(f));
    if (remaining.length === 0) {
      warnings.push(
        'Has excluido todas las familias de modelos: no quedaría nada que entrenar. Deja al menos una.',
      );
    } else if (remaining.length === 1) {
      warnings.push(
        'Solo queda una familia de modelos: el ensamblado no podrá combinar modelos distintos y la precisión suele bajar.',
      );
    }
  }

  if (ctx.usesHoldout && !ctx.isTimeSeries) {
    if (config.testSize >= 0.4) {
      warnings.push(
        `Reservas un ${Math.round(config.testSize * 100)} % para test: el modelo aprende con menos datos. Lo habitual es un 20 %.`,
      );
    } else if (config.testSize <= 0.1) {
      warnings.push(
        'Con un 10 % para test, en datasets pequeños la métrica final se calcula con pocas filas y es menos fiable.',
      );
    }
  }

  if (ctx.featureCount > 0 && config.excludedColumns.length > 0) {
    const remaining = ctx.featureCount - config.excludedColumns.length;
    if (remaining <= 0) {
      warnings.push(
        'Has excluido todas las columnas: el modelo no tendría datos con los que predecir.',
      );
    } else if (config.excludedColumns.length >= ctx.featureCount / 2) {
      warnings.push(
        `Excluyes ${config.excludedColumns.length} de ${ctx.featureCount} columnas: el modelo predice con menos información y puede perder precisión.`,
      );
    }
  }

  if (ctx.isTimeSeries && config.predictionLength !== null && config.predictionLength > 12) {
    warnings.push(
      `Predecir ${config.predictionLength} pasos hacia delante es más difícil: los valores más lejanos serán menos precisos.`,
    );
  }

  return warnings;
}

/** 0–100. Uses the larger of models done and time spent; stays below 100 until ready. */
export function trainingProgressPercent(progress: TrainingProgress | null): number | null {
  if (!progress || !progress.stage) return null;
  if (progress.stage === 'metrics') return 95;
  const byModels =
    progress.modelsTotal && progress.modelsTotal > 0
      ? progress.modelsDone / progress.modelsTotal
      : 0;
  const byTime =
    progress.timeLimit && progress.elapsedSeconds !== null
      ? progress.elapsedSeconds / progress.timeLimit
      : 0;
  return Math.round(Math.min(0.95, Math.max(byModels, byTime)) * 100);
}

export function trainingProgressText(progress: TrainingProgress | null): string {
  if (!progress || !progress.stage) return 'Esperando a que empiece el entrenamiento…';
  const parts = [STAGE_LABELS[progress.stage]];

  if (progress.stage === 'fitting' || progress.stage === 'ensembling') {
    if (progress.modelsTotal) {
      parts.push(
        `${Math.min(progress.modelsDone, progress.modelsTotal)} de ≈${progress.modelsTotal} modelos`,
      );
    } else if (progress.modelsDone > 0) {
      parts.push(`${progress.modelsDone} modelos entrenados`);
    }
    if (progress.currentModel) {
      parts.push(`ahora: ${progress.currentModel}`);
    }
  }

  if (progress.elapsedSeconds !== null && progress.timeLimit) {
    parts.push(
      `${formatDuration(progress.elapsedSeconds)} de ${formatDuration(progress.timeLimit)} como máximo`,
    );
  }
  return parts.join(' · ');
}

/** One line describing a configuration, for experiment lists. */
export function describeConfig(config: TrainingConfig, defaultTimeLimit: number | null): string {
  const parts = [`Calidad ${PRESET_INFO[config.presets].label.toLowerCase()}`];
  const timeLimit = config.timeLimit ?? defaultTimeLimit;
  if (timeLimit) parts.push(`${formatDuration(timeLimit)} máx.`);
  if (config.evalMetric) parts.push(`optimiza ${metricLabel(config.evalMetric)}`);
  if (config.excludedModelTypes.length) {
    parts.push(`sin ${config.excludedModelTypes.join(', ')}`);
  }
  if (config.excludedColumns.length) {
    parts.push(`${config.excludedColumns.length} columnas excluidas`);
  }
  parts.push(`semilla ${config.seed}`);
  return parts.join(' · ');
}
