import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibTimeSeriesChart } from './lib-time-series-chart';

describe('LibTimeSeriesChart', () => {
  let component: LibTimeSeriesChart;
  let fixture: ComponentFixture<LibTimeSeriesChart>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibTimeSeriesChart]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibTimeSeriesChart);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
