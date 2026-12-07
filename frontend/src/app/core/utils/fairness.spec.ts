import { GroupReport, GroupRow } from '../interfaces/fairness.interface';
import { gapLevel, underrepresentedGroups, worstGroupSentence } from './fairness';

const row = (group: string, metric: number, changes: Partial<GroupRow> = {}): GroupRow => ({
  group,
  trainRows: 100,
  trainShare: 0.3,
  testRows: 40,
  testShare: 0.3,
  metric,
  selectionRate: null,
  truePositiveRate: null,
  small: false,
  worst: false,
  ...changes,
});

const report = (groups: GroupRow[], metric: 'accuracy' | 'mae' = 'accuracy'): GroupReport => ({
  column: 'region',
  metric,
  higherIsBetter: metric === 'accuracy',
  positiveClass: null,
  groups,
  demographicParityDifference: null,
  equalOpportunityDifference: null,
});

describe('gapLevel', () => {
  it('reads under 10 % as small and from 20 % as large', () => {
    expect(gapLevel(0.05)).toBe('small');
    expect(gapLevel(0.1)).toBe('moderate');
    expect(gapLevel(0.2)).toBe('large');
  });
});

describe('worstGroupSentence', () => {
  it('compares the worst group with the best reliable one', () => {
    const sentence = worstGroupSentence(
      report([
        row('norte', 0.94),
        row('sur', 0.62, { worst: true }),
        row('islas', 1, { small: true }),
      ]),
    );
    expect(sentence).toBe(
      'Para «sur» el modelo acierta el 62 %, frente a «norte», donde acierta el 94 %.',
    );
  });

  it('talks about error for regression, where lower is better', () => {
    const sentence = worstGroupSentence(
      report([row('a', 2), row('b', 3.5), row('c', 9, { worst: true })], 'mae'),
    );
    expect(sentence).toContain('se equivoca de media en 9');
    expect(sentence).toContain('«a»');
  });

  it('is silent when no group stands out', () => {
    expect(worstGroupSentence(report([row('a', 0.9), row('b', 0.9)]))).toBeNull();
  });
});

describe('underrepresentedGroups', () => {
  it('lists groups under 5 % of the training rows', () => {
    expect(
      underrepresentedGroups(report([row('a', 0.9), row('b', 0.8, { trainShare: 0.02 })])),
    ).toEqual(['b']);
  });
});
