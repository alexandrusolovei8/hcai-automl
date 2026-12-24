import { ExperimentDetail } from '../interfaces/experiment.interface';
import { GroupReport } from '../interfaces/fairness.interface';
import { MetricsResponse } from '../interfaces/prediction.interface';
import { describeEvaluationSet } from './evaluation-set';
import { GAP_LABELS, gapLevel, pct, worstGroupSentence } from './fairness';
import { comparisonMetricRows, modelFamilyName, rankModels } from './model-insights';
import { resultsSummarySentence } from './results-summary';
import { describeConfig, formatDuration, metricLabel } from './training-config';

export interface ModelCardInput {
  experiment: ExperimentDetail;
  projectName: string | null;
  openmlTaskId: number | null;
  /** One report per possibly sensitive column; null when they could not be loaded. */
  fairness: GroupReport[] | null;
  exportedAt: Date;
}

const PROBLEM_LABELS: Record<string, string> = {
  binary: 'Clasificación binaria',
  multiclass: 'Clasificación multiclase',
  regression: 'Regresión',
  time_series: 'Serie temporal',
};

const TOP_MODELS = 5;
const TOP_FEATURES = 10;

const num = (value: number | null, digits = 3): string =>
  value === null ? '—' : value.toLocaleString('es-ES', { maximumFractionDigits: digits });

/** Text from the user's data, safe inside a table cell or a line. */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/[\\`*_[\]<>|#]/g, (char) => `\\${char}`)
    .replace(/\s+/g, ' ')
    .trim();
}

function table(header: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n');
}

function metricsSection(metrics: MetricsResponse | null, problemType: string | null): string {
  const rows = comparisonMetricRows([metrics]).map((row) => [row.label, row.values[0] ?? '—']);
  return [
    resultsSummarySentence(problemType ?? undefined, metrics),
    rows.length ? table(['Métrica', 'Valor en test'], rows) : 'No hay métricas guardadas.',
    describeEvaluationSet(metrics?.evaluation),
  ]
    .filter(Boolean)
    .join('\n\n');
}

function groupSection(report: GroupReport): string {
  const binary = report.positiveClass !== null;
  const accuracy = report.metric === 'accuracy';
  const positive = escapeMarkdown(report.positiveClass ?? '');
  const share = (value: number | null) => (value === null ? '—' : pct(value));
  const header = [
    'Grupo',
    'Filas en test',
    accuracy ? 'Aciertos' : 'Error medio (MAE)',
    ...(binary ? [`Predichos «${positive}»`, `«${positive}» reales detectados`] : []),
  ];
  const rows = report.groups.map((g) => [
    escapeMarkdown(g.group) + (g.small ? ' (pocos datos)' : ''),
    num(g.testRows, 0),
    accuracy ? share(g.metric) : num(g.metric, 2),
    ...(binary ? [share(g.selectionRate), share(g.truePositiveRate)] : []),
  ]);
  const gap = (label: string, value: number | null) =>
    value === null
      ? null
      : `- ${label}: ${pct(value)} (${GAP_LABELS[gapLevel(value)].toLowerCase()})`;
  const gaps = [
    gap('Paridad demográfica, diferencia máxima entre grupos', report.demographicParityDifference),
    gap('Igualdad de oportunidades, diferencia máxima', report.equalOpportunityDifference),
  ].filter((line): line is string => line !== null);
  const sentence = worstGroupSentence(report);
  return [
    `### Por «${escapeMarkdown(report.column)}»`,
    table(header, rows),
    gaps.join('\n'),
    sentence ? escapeMarkdown(sentence) : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function fairnessSection(input: ModelCardInput): string {
  if (input.experiment.problemType === 'time_series') {
    return 'El análisis por grupos no está disponible para series temporales.';
  }
  if (input.fairness === null) {
    return 'No se pudo cargar el análisis por grupos al exportar esta ficha.';
  }
  if (!input.fairness.length) {
    return 'La aplicación no detectó columnas con posibles atributos sensibles (sexo, edad, origen…). Eso no demuestra que el modelo sea justo: puedes analizar cualquier otra columna en la pantalla de resultados.';
  }
  return [
    'Resultados del modelo en el conjunto de test, separados por posibles atributos sensibles.',
    ...input.fairness.map(groupSection),
  ].join('\n\n');
}

/** The model card as a Markdown document, to keep next to the model or share. */
export function modelCardMarkdown(input: ModelCardInput): string {
  const { experiment } = input;
  const name = escapeMarkdown(input.projectName ?? `Proyecto ${experiment.projectId}`);
  const date = (value: Date) =>
    value.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const metric = experiment.mainMetric;

  const facts: [string, string][] = [
    ['Proyecto', name],
    [
      'Tipo de problema',
      PROBLEM_LABELS[experiment.problemType ?? ''] ?? experiment.problemType ?? 'Sin definir',
    ],
    ['Datos', input.openmlTaskId ? `Tarea ${input.openmlTaskId} de OpenML` : 'Datos del usuario'],
    ['Experimento', String(experiment.id)],
    ['Entrenado', date(experiment.createdAt)],
    ['Tiempo de entrenamiento', formatDuration(experiment.fitSeconds) || '—'],
    [
      'Algoritmo ganador',
      `${modelFamilyName(experiment.bestModel)}${experiment.bestModel ? ` (\`${experiment.bestModel}\`)` : ''}`,
    ],
    ['Métrica principal', metric ? `${metricLabel(metric.metric)}: ${num(metric.value)}` : '—'],
  ];

  const ranked = rankModels(experiment.leaderboard, experiment.bestModel, TOP_MODELS);
  const features = Object.entries(experiment.featureImportance)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_FEATURES);
  const excluded = experiment.config.excludedColumns.map(escapeMarkdown);

  const sections: [string, string][] = [
    ['Datos básicos', table(['', ''], facts)],
    [
      'Uso previsto',
      [
        'Apoyar decisiones sobre casos parecidos a los datos de entrenamiento. La decisión final debe tomarla una persona.',
        'No está pensado para decidir de forma automática sobre personas ni para casos muy distintos de los que vio al entrenar.',
      ].join('\n\n'),
    ],
    ['Resultados', metricsSection(experiment.metrics, experiment.problemType)],
  ];
  if (ranked.length) {
    sections.push([
      'Modelos probados',
      [
        table(
          ['Modelo', 'Validación', 'Test', 'Elegido'],
          ranked.map((m) => [
            `\`${m.model}\``,
            num(m.validationValue),
            num(m.testValue),
            m.isChosen ? 'sí' : '',
          ]),
        ),
        'El modelo se elige por su resultado en validación, no en test.',
      ].join('\n\n'),
    ]);
  }
  if (features.length) {
    sections.push([
      'Variables más importantes',
      table(
        ['Variable', 'Importancia'],
        features.map(([feature, value]) => [escapeMarkdown(feature), num(value, 4)]),
      ),
    ]);
  }
  sections.push(
    ['Análisis por grupos', fairnessSection(input)],
    [
      'Limitaciones',
      [
        '- Las métricas describen el conjunto de test; con datos de otra época u otro origen pueden empeorar.',
        '- Las explicaciones (SHAP, importancia) dicen en qué se fija el modelo, no qué causa el resultado.',
        '- Si los datos recogen decisiones injustas del pasado, el modelo puede repetirlas.',
      ].join('\n'),
    ],
    [
      'Configuración',
      describeConfig(experiment.config, null) +
        (excluded.length ? `\n\nColumnas excluidas: ${excluded.join(', ')}.` : ''),
    ],
  );

  return [
    `# Ficha del modelo: ${name}`,
    `> Generada con HCAI AutoML el ${date(input.exportedAt)}. El modelo es fruto de un entrenamiento automático y puede equivocarse.`,
    ...sections.map(([title, body]) => `## ${title}\n\n${body}`),
  ]
    .join('\n\n')
    .concat('\n');
}

/** "Riesgo crediticio" → "model-card-riesgo-crediticio-7.md" */
export function modelCardFilename(projectName: string | null, experimentId: number): string {
  const slug = (projectName ?? 'modelo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `model-card-${slug || 'modelo'}-${experimentId}.md`;
}
