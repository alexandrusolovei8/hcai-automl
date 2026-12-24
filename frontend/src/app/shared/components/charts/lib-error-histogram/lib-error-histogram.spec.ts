import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibErrorHistogram } from './lib-error-histogram';

describe('LibErrorHistogram', () => {
  let component: LibErrorHistogram;
  let fixture: ComponentFixture<LibErrorHistogram>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibErrorHistogram],
    }).compileComponents();

    fixture = TestBed.createComponent(LibErrorHistogram);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('labels small errors with decimals and paints the bin of zero green', () => {
    fixture.componentRef.setInput('errors', [-0.04, -0.01, 0, 0.01, 0.05]);
    fixture.detectChanges();
    const labels = component.chartData!.labels as string[];
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).not.toContain('0 a 0');
    const colours = component.chartData!.datasets[0].backgroundColor as string[];
    expect(colours.filter((c) => c !== colours[0]).length).toBe(1);
  });

  it('draws one bar when every error is the same', () => {
    fixture.componentRef.setInput('errors', [0, 0, 0]);
    fixture.detectChanges();
    expect(component.chartData!.datasets[0].data).toEqual([3]);
  });
});
