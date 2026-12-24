import { Component, inject, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { LoginDirective } from './login.directive';
import { ReactiveFormsModule } from '@angular/forms';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from '../../core/services/auth/auth.service';
import { Router, RouterLink } from '@angular/router';
import { LoginRequestDTO } from '../../core/interfaces/auth.interface';
import { NotificationService } from '../../core/services/notification.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { safeReturnUrl } from '../../core/utils/return-url';
import { APP_ROUTES } from '../../app.routes';

@Component({
  selector: 'app-login',
  imports: [
    MatCardModule,
    ReactiveFormsModule,
    MatInputModule,
    MatIconModule,
    MatButtonModule,
    RouterLink,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login extends LoginDirective {
  private _authService = inject(AuthService);
  private _router = inject(Router);
  private _notificationService = inject(NotificationService);

  hidePassword = true;
  readonly isSubmitting = signal(false);

  onSubmit() {
    if (this.loginForm.invalid || this.isSubmitting()) return;
    const formValue = this.loginForm.getRawValue();

    const credentials: LoginRequestDTO = {
      email: formValue.email ?? '',
      password: formValue.password ?? '',
    };

    this.isSubmitting.set(true);
    this._authService.login(credentials).subscribe({
      next: () => {
        // Back to the page that asked for a session, if there was one.
        const wanted: unknown = this._router.parseUrl(this._router.url).queryParams['returnUrl'];
        this._router.navigateByUrl(safeReturnUrl(wanted, '/' + APP_ROUTES.DASHBOARD));
      },
      error: (error) => {
        this.isSubmitting.set(false);
        this._notificationService.showNotification(
          apiErrorMessage(error, 'No se pudo iniciar sesión. Comprueba tu conexión.'),
          'Cerrar',
          4000,
        );
      },
    });
  }
}
