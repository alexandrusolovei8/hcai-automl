import { inject, Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  private _snack = inject(MatSnackBar);

  showNotification(message: string, action: string, duration: number) {
    setTimeout(() => {
      this._snack.open(message, action, {
        duration: duration,
        horizontalPosition: 'center',
        verticalPosition: 'top',
      });
    });
  }
}
