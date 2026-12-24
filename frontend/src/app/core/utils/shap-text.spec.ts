import { ShapData } from '../interfaces/prediction.interface';
import { formatValue, shapSentence, topContributions } from './shap-text';

const entry = (feature: string, contribution: number, originalValue: string | number = 1) => ({
  feature,
  contribution,
  originalValue,
});

describe('shap-text', () => {
  it('formats values as a person would write them', () => {
    expect(formatValue(1234567.891)).toBe('1.234.567,89');
    expect(formatValue(true)).toBe('sí');
    expect(formatValue(null)).toBe('sin dato');
  });

  it('adds up the variables that do not fit', () => {
    const top = topContributions(
      [entry('a', 1), entry('b', -5), entry('c', 2), entry('d', 0.5)],
      3,
    );
    expect(top.map((e) => e.feature)).toEqual(['b', 'c', 'Otras 2 variables']);
    expect(top[2].contribution).toBe(1.5);
  });

  it('says what pushed a number up or down', () => {
    const shap: ShapData = {
      baseValue: 200,
      explanations: [entry('barrio', -40, 'Puerto'), entry('metros', 25, 92), entry('x', 0.1)],
    };
    expect(shapSentence(shap)).toBe(
      'Lo que más ha pesado: barrio (Puerto) baja el resultado; metros (92) sube el resultado.',
    );
  });

  it('refers to the explained class in a classification', () => {
    const shap: ShapData = {
      baseValue: 0.5,
      explainedClass: 'no',
      explanations: [entry('historial', 0.2, 'bueno')],
    };
    expect(shapSentence(shap)).toContain('historial (bueno) apunta a «no»');
  });

  it('has nothing to say when no variable matters', () => {
    expect(shapSentence({ baseValue: 1, explanations: [entry('a', 0)] })).toBeNull();
  });
});
