/**
 * Checks of a separate test file ("Dos archivos") against the training file,
 * done in the browser as soon as both are uploaded. Training repeats them in
 * the backend (services/dataset_training.py).
 */

/** Training columns the test file does not have, in training order. */
export function missingTestColumns(trainColumns: string[], testColumns: string[]): string[] {
  const inTest = new Set(testColumns);
  return trainColumns.filter((name) => !inTest.has(name));
}

/** Message that blocks the columns step, or null when the test file is usable. */
export function testFileTargetProblem(target: string | null, missing: string[]): string | null {
  if (!target || !missing.includes(target)) return null;
  return (
    `El archivo de test no tiene la columna objetivo «${target}», así que no se puede medir ` +
    'el modelo con él. Suele pasar con el test de una competición (por ejemplo, de Kaggle), ' +
    'que no trae las respuestas. Vuelve al paso anterior y elige «Un archivo» con tu archivo ' +
    'de entrenamiento: la aplicación separará una parte para el test.'
  );
}

/** Warning for the other missing columns: they must be excluded from training. */
export function testFileMissingColumnsNote(
  target: string | null,
  missing: string[],
): string | null {
  const others = missing.filter((name) => name !== target);
  if (others.length === 0) return null;
  const shown = others
    .slice(0, 5)
    .map((name) => `«${name}»`)
    .join(', ');
  const more = others.length > 5 ? ` y ${others.length - 5} más` : '';
  return (
    `Al archivo de test le faltan columnas del de entrenamiento: ${shown}${more}. ` +
    'Exclúyelas del entrenamiento en el paso siguiente o sube un test con las mismas columnas.'
  );
}
