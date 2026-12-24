import { ShapData, ShapExplanation } from '../interfaces/prediction.interface';

/** A value as the user would write it. */
export function formatValue(value: unknown, digits = 2): string {
  if (value === null || value === undefined || value === '') return 'sin dato';
  if (typeof value === 'boolean') return value ? 'sí' : 'no';
  if (typeof value === 'number') {
    return value.toLocaleString('es-ES', { maximumFractionDigits: digits });
  }
  return String(value);
}

/** Strongest first. Past `max`, the rest are added up in one last entry. */
export function topContributions(explanations: ShapExplanation[], max: number): ShapExplanation[] {
  const ranked = [...explanations].sort(
    (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution),
  );
  if (ranked.length <= max) return ranked;
  const rest = ranked.slice(max - 1);
  return [
    ...ranked.slice(0, max - 1),
    {
      feature: `Otras ${rest.length} variables`,
      originalValue: null,
      contribution: rest.reduce((sum, e) => sum + e.contribution, 0),
    },
  ];
}

/** The explanation in one sentence: what pushed the prediction most, and which way. */
export function shapSentence(shap: ShapData): string | null {
  const total = shap.explanations.reduce((sum, e) => sum + Math.abs(e.contribution), 0);
  const top = topContributions(shap.explanations, Infinity)
    .slice(0, 3)
    // Under 5 % of the total is noise, not a reason.
    .filter((e) => total > 0 && Math.abs(e.contribution) / total >= 0.05);
  if (!top.length) return null;

  const [up, down] = shap.explainedClass
    ? [`apunta a «${shap.explainedClass}»`, `apunta en contra de «${shap.explainedClass}»`]
    : ['sube el resultado', 'baja el resultado'];
  const parts = top.map(
    (e) => `${e.feature} (${formatValue(e.originalValue)}) ${e.contribution >= 0 ? up : down}`,
  );
  return `Lo que más ha pesado: ${parts.join('; ')}.`;
}
