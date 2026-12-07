import { BUILT_IN_GLOSSARY, findBuiltInTerm, normalizeTerm } from './glossary-terms';

describe('built-in glossary', () => {
  it('ignores accents and case', () => {
    expect(normalizeTerm('  Matriz de Confusión ')).toBe('matriz de confusion');
  });

  it('finds a term by its name or by an alias', () => {
    expect(findBuiltInTerm('Exactitud (accuracy)')?.term).toBe('Exactitud (accuracy)');
    expect(findBuiltInTerm('ROC AUC')?.term).toBe('AUC ROC');
    expect(findBuiltInTerm('r2')?.term).toBe('R²');
  });

  it('returns null for an unknown term', () => {
    expect(findBuiltInTerm('término inventado')).toBeNull();
  });

  it('has no alias shared by two terms', () => {
    const keys = BUILT_IN_GLOSSARY.flatMap((e) => [e.term, ...(e.aliases ?? [])]).map(
      normalizeTerm,
    );
    const owners = new Map<string, number>();
    BUILT_IN_GLOSSARY.forEach((e, i) =>
      [e.term, ...(e.aliases ?? [])].map(normalizeTerm).forEach((k) => {
        if (owners.has(k) && owners.get(k) !== i) throw new Error(`duplicated key ${k}`);
        owners.set(k, i);
      }),
    );
    expect(keys.length).toBeGreaterThan(BUILT_IN_GLOSSARY.length);
  });
});
