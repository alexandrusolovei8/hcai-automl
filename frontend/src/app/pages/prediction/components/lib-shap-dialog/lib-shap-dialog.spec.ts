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
            baseValue: 100,
            explanations: [{ feature: 'superficie', originalValue: 90, contribution: 25 }],
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LibShapDialog);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('sums the contributions and says the reason in words', () => {
    expect(component.finalPrediction).toBe(125);
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('superficie (90) sube el resultado');
    expect(text).toContain('125');
  });
});
