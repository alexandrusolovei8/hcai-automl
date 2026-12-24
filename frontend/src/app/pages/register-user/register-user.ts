import { Component, inject, signal } from '@angular/core';
import { FormGroupDirective, ReactiveFormsModule } from '@angular/forms';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { RegisterUserForm } from './register-user.directive';
import { RegisterRequestDTO } from '../../core/interfaces/auth.interface';
import { MatIconModule } from '@angular/material/icon';
import { NotificationService } from '../../core/services/notification.service';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth/auth.service';
import { apiErrorMessage } from '../../core/utils/api-error';
import { APP_ROUTES } from '../../app.routes';

@Component({
  selector: 'app-register-user',
  imports: [
    ReactiveFormsModule,
    MatInputModule,
    MatFormFieldModule,
    MatButtonModule,
    MatCardModule,
    MatRadioModule,
    MatIconModule,
    RouterLink,
  ],
  templateUrl: './register-user.html',
  styleUrl: './register-user.scss',
})
export class RegisterUser extends RegisterUserForm {
  private _authService = inject(AuthService);
  private _notificationService = inject(NotificationService);
  private _router = inject(Router);

  userRegistered = false;
  hidePassword = true;
  readonly isSubmitting = signal(false);

  onSubmit(formDirective: FormGroupDirective) {
    if (this.registerForm.valid && !this.isSubmitting()) {
      const experienceLevel = this._checkExpertise();
      const formValue = this.userForm.getRawValue();

      const userData: RegisterRequestDTO = {
        name: formValue.name ?? '',
        last_name: formValue.lastName ?? '',
        age: formValue.age ?? 0,
        email: formValue.email ?? '',
        password: formValue.password ?? '',
        experience_level: experienceLevel,
      };

      this.isSubmitting.set(true);
      this._authService.registerUser(userData).subscribe({
        next: (response) => {
          this._notificationService.showNotification(
            `Cuenta creada. Tu nivel es ${response.experienceLevel}; puedes cambiarlo en el menú de tu cuenta.`,
            'Cerrar',
            6000,
          );

          this.userRegistered = true;
          formDirective.resetForm();
          this.registerForm.reset();
          // A new account has no models yet: the dashboard offers the first steps.
          this._router.navigate(['/' + APP_ROUTES.DASHBOARD]);
        },
        error: (error) => {
          this.isSubmitting.set(false);
          this._notificationService.showNotification(
            apiErrorMessage(error, 'No se pudo crear la cuenta. Inténtalo de nuevo.'),
            'Cerrar',
            4000,
          );
        },
      });
    }
  }
}
