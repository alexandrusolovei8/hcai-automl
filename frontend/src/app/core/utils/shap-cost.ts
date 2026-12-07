import { ShapCost } from '../interfaces/prediction.interface';

function duration(seconds: number): string {
  if (seconds < 90) return `unos ${Math.round(seconds)} segundos`;
  const minutes = Math.round(seconds / 60);
  return minutes === 1 ? 'alrededor de 1 minuto' : `unos ${minutes} minutos`;
}

/** Why an explanation will be slow and roughly how long it takes, for the confirm dialog. */
export function shapCostMessage(cost: ShapCost): string {
  const time = cost.estimatedSeconds === null ? 'bastante' : duration(cost.estimatedSeconds);
  const why = cost.reasons.length ? ` porque ${cost.reasons.join(' y ')}` : '';
  return (
    `Calcular por qué el modelo dio esta predicción (SHAP) llevará ${time}${why}. ` +
    'Mientras tanto puedes seguir usando la aplicación.'
  );
}
