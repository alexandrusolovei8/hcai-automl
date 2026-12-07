import { shapCostMessage } from './shap-cost';

describe('shapCostMessage', () => {
  it('gives the time and the reasons', () => {
    const message = shapCostMessage({
      estimatedSeconds: 240,
      slow: true,
      reasons: ['el modelo usa 40 columnas'],
    });
    expect(message).toContain('unos 4 minutos');
    expect(message).toContain('porque el modelo usa 40 columnas');
  });

  it('copes with an unknown estimate', () => {
    expect(shapCostMessage({ estimatedSeconds: null, slow: true, reasons: [] })).toContain(
      'llevará bastante.',
    );
  });
});
