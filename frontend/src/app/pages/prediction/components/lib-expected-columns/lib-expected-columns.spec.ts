import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibExpectedColumns } from './lib-expected-columns';

describe('LibExpectedColumns', () => {
  let component: LibExpectedColumns;
  let fixture: ComponentFixture<LibExpectedColumns>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibExpectedColumns]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibExpectedColumns);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
