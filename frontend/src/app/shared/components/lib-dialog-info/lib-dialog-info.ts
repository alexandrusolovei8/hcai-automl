import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-lib-dialog-info',
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  templateUrl: './lib-dialog-info.html',
  styleUrl: './lib-dialog-info.scss',
})
export class LibDialogInfo {
  readonly dialogRef = inject(MatDialogRef<LibDialogInfo>);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly data = inject<any>(MAT_DIALOG_DATA);

  close() {
    this.dialogRef.close();
  }
}
