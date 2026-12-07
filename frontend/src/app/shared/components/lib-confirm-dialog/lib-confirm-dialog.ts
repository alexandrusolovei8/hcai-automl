import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Observable } from 'rxjs';

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Destructive actions get a warn-coloured button. */
  destructive?: boolean;
}

/** Asks before an action that cannot be undone. Closes with true when confirmed. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-confirm-dialog',
  imports: [MatDialogModule, MatButtonModule],
  templateUrl: './lib-confirm-dialog.html',
  styleUrl: './lib-confirm-dialog.scss',
})
export class LibConfirmDialog {
  readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}

export function confirmAction(dialog: MatDialog, data: ConfirmDialogData): Observable<boolean> {
  return dialog
    .open<LibConfirmDialog, ConfirmDialogData, boolean>(LibConfirmDialog, {
      data,
      width: '440px',
      autoFocus: 'dialog',
    })
    .afterClosed() as Observable<boolean>;
}
