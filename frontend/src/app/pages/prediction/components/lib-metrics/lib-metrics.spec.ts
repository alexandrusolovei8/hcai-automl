import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibMetrics } from './lib-metrics';

describe('LibMetrics', () => {
  let component: LibMetrics;
  let fixture: ComponentFixture<LibMetrics>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibMetrics]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibMetrics);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
