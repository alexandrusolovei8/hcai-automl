import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibFeatureImportance } from './lib-feature-importance';

describe('LibFeatureImportance', () => {
  let component: LibFeatureImportance;
  let fixture: ComponentFixture<LibFeatureImportance>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibFeatureImportance]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibFeatureImportance);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
