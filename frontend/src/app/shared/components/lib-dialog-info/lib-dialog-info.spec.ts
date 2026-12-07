import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { LibDialogInfo } from './lib-dialog-info';

describe('LibDialogInfo', () => {
  let component: LibDialogInfo;
  let fixture: ComponentFixture<LibDialogInfo>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibDialogInfo],
      providers: [
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: MAT_DIALOG_DATA, useValue: {} },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LibDialogInfo);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
