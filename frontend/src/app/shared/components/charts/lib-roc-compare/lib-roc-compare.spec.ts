import { TestBed } from '@angular/core/testing';
import { LibRocCompare } from './lib-roc-compare';

describe('LibRocCompare', () => {
  it('draws one curve per experiment plus the random reference', async () => {
    await TestBed.configureTestingModule({ imports: [LibRocCompare] }).compileComponents();
    const fixture = TestBed.createComponent(LibRocCompare);
    const component = fixture.componentInstance;
    component.series = [
      { label: 'Experimento 1', auc: 0.9, fpr: [0, 1], tpr: [0, 1] },
      { label: 'Experimento 2', auc: 0.8, fpr: [0, 1], tpr: [0, 1] },
    ];
    component.ngOnChanges();
    expect(component.chartData?.datasets).toHaveLength(3);
    expect(component.chartData?.datasets[0].label).toContain('AUC = 0,9');
    expect(component.ariaLabel).toContain('Experimento 2: AUC 0,8');
  });
});
