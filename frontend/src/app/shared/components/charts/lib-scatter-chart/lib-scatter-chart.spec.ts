import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibScatterChart } from './lib-scatter-chart';

describe('LibScatterChart', () => {
  let component: LibScatterChart;
  let fixture: ComponentFixture<LibScatterChart>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibScatterChart]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibScatterChart);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
