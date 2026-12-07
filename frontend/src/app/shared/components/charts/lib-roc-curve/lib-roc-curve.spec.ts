import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibRocCurve } from './lib-roc-curve';

describe('LibRocCurve', () => {
  let component: LibRocCurve;
  let fixture: ComponentFixture<LibRocCurve>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibRocCurve],
    }).compileComponents();

    fixture = TestBed.createComponent(LibRocCurve);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('adds the random-classifier diagonal next to the model curve', () => {
    component.rocData = { fpr: [0, 0, 0.5, 1], tpr: [0, 0.8, 0.9, 1] };
    component.auc = 0.9;
    component.ngOnChanges();

    const datasets = component.chartData?.datasets ?? [];
    expect(datasets.length).toBe(2);
    expect(datasets[0].data[1]).toEqual({ x: 0, y: 0.8 });
    expect(datasets[1].data).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ]);
  });
});
