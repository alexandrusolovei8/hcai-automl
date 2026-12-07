import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibDataDictionary } from './lib-data-dictionary';

describe('LibDataDictionary', () => {
  let component: LibDataDictionary;
  let fixture: ComponentFixture<LibDataDictionary>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibDataDictionary]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibDataDictionary);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
