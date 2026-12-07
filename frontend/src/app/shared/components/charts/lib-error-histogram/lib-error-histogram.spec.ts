import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibErrorHistogram } from './lib-error-histogram';

describe('LibErrorHistogram', () => {
  let component: LibErrorHistogram;
  let fixture: ComponentFixture<LibErrorHistogram>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibErrorHistogram]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibErrorHistogram);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
