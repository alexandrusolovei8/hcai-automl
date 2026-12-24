import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibFeatureImportance, MAX_FEATURES } from './lib-feature-importance';

describe('LibFeatureImportance', () => {
  let component: LibFeatureImportance;
  let fixture: ComponentFixture<LibFeatureImportance>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibFeatureImportance],
    }).compileComponents();

    fixture = TestBed.createComponent(LibFeatureImportance);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('grows with the number of variables and stops at the most important ones', () => {
    const data = (n: number) =>
      Object.fromEntries(Array.from({ length: n }, (_, i) => [`v${i}`, i / 100]));
    fixture.componentRef.setInput('featureData', data(5));
    fixture.detectChanges();
    const small = component.height;

    fixture.componentRef.setInput('featureData', data(MAX_FEATURES + 10));
    fixture.detectChanges();
    expect(component.height).toBeGreaterThan(small);
    expect(component.chartData!.labels!.length).toBe(MAX_FEATURES);
    expect(component.chartData!.labels![0]).toBe(`v${MAX_FEATURES + 9}`);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('10 más');
  });
});
