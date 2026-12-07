import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibGlossaryLegend } from './lib-glossary-legend';

describe('LibGlossaryLegend', () => {
  let component: LibGlossaryLegend;
  let fixture: ComponentFixture<LibGlossaryLegend>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibGlossaryLegend]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibGlossaryLegend);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
