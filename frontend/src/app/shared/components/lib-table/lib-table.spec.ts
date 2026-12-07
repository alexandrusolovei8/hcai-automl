import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibTable } from './lib-table';

describe('LibTable', () => {
  let component: LibTable;
  let fixture: ComponentFixture<LibTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibTable]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibTable);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
