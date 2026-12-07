import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { LibShapDialog } from './lib-shap-dialog';

describe('LibShapDialog', () => {
  let component: LibShapDialog;
  let fixture: ComponentFixture<LibShapDialog>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibShapDialog],
      providers: [
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            baseValue: 0,
            explanations: [],
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LibShapDialog);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
