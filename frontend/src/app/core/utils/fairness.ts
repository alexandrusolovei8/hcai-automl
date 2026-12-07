import {
  GroupAnalysis,
  GroupAnalysisDTO,
  GroupReport,
  GroupRow,
} from '../interfaces/fairness.interface';

export function toGroupAnalysis(dto: GroupAnalysisDTO): GroupAnalysis {
  const report = dto.report;
  return {
    available: dto.available,
    suggested: dto.suggested,
    highCriticality: dto.high_criticality,
    report: report
      ? {
          column: report.column,
          metric: report.metric,
          higherIsBetter: report.higher_is_better,
          positiveClass: report.positive_class,
          demographicParityDifference: report.demographic_parity_difference,
          equalOpportunityDifference: report.equal_opportunity_difference,
          groups: report.groups.map((g) => ({
            group: g.group,
            trainRows: g.train_rows,
            trainShare: g.train_share,
            testRows: g.test_rows,
            testShare: g.test_share,
            metric: g.metric,
            selectionRate: g.selection_rate,
            truePositiveRate: g.true_positive_rate,
            small: g.small,
            worst: g.worst,
          })),
        }
      : null,
  };
}

export type GapLevel = 'small' | 'moderate' | 'large';

/**
 * Rule of thumb for a fairness difference (0 = every group treated the same).
 * Common practice reads under 0.1 as small and over 0.2 as large; it is a guide,
 * not a legal threshold.
 */
export function gapLevel(difference: number): GapLevel {
  if (difference < 0.1) return 'small';
  if (difference < 0.2) return 'moderate';
  return 'large';
}

export const GAP_LABELS: Record<GapLevel, string> = {
  small: 'Diferencia pequeña',
  moderate: 'Diferencia moderada',
  large: 'Diferencia grande',
};

export const pct = (value: number): string =>
  `${(value * 100).toLocaleString('es-ES', { maximumFractionDigits: 0 })} %`;

const num = (value: number): string => value.toLocaleString('es-ES', { maximumFractionDigits: 2 });

function metricText(report: GroupReport, row: GroupRow): string {
  return report.metric === 'accuracy'
    ? `acierta el ${pct(row.metric!)}`
    : `se equivoca de media en ${num(row.metric!)}`;
}

/** One sentence about the worst group against the best one, or null if no group stands out. */
export function worstGroupSentence(report: GroupReport): string | null {
  const worst = report.groups.find((g) => g.worst);
  if (!worst || worst.metric === null) return null;
  const others = report.groups.filter((g) => !g.small && !g.worst && g.metric !== null);
  if (others.length === 0) return null;
  const best = others.reduce((a, b) =>
    report.higherIsBetter ? (a.metric! >= b.metric! ? a : b) : a.metric! <= b.metric! ? a : b,
  );
  return (
    `Para «${worst.group}» el modelo ${metricText(report, worst)}, ` +
    `frente a «${best.group}», donde ${metricText(report, best)}.`
  );
}

/** Groups the model barely saw when training (under 5 % of the rows). */
export function underrepresentedGroups(report: GroupReport): string[] {
  return report.groups.filter((g) => g.trainShare < 0.05).map((g) => g.group);
}
