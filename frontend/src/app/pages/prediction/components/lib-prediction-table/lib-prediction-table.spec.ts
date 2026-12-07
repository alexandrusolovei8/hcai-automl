import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibPredictionTable } from './lib-prediction-table';

describe('LibPredictionTable', () => {
  let component: LibPredictionTable;
  let fixture: ComponentFixture<LibPredictionTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibPredictionTable]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibPredictionTable);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
