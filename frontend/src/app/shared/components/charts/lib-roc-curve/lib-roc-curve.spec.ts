import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibRocCurve } from './lib-roc-curve';

describe('LibRocCurve', () => {
  let component: LibRocCurve;
  let fixture: ComponentFixture<LibRocCurve>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibRocCurve]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibRocCurve);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
