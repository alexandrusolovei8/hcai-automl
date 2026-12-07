import { Component, inject } from '@angular/core';
import { FormGroupDirective, ReactiveFormsModule } from '@angular/forms';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { RegisterUserForm } from './register-user.directive';
import { ExperienceLevel, RegisterRequestDTO } from '../../core/interfaces/auth.interface';
import { MatIconModule } from '@angular/material/icon';
import { NotificationService } from '../../core/services/notification.service';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth/auth.service';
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

  onSubmit(formDirective: FormGroupDirective) {
    if (this.registerForm.valid) {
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

      this._authService.registerUser(userData).subscribe({
        next: (response) => {
          this._notificationService.showNotification(
            'Usuario registrado con éxito',
            'Cerrar',
            3000,
          );

          localStorage.setItem('userName', response.username);
          localStorage.setItem('experienceLevel', response.experienceLevel);
          this.userRegistered = true;
          formDirective.resetForm();
          this.registerForm.reset();
          if (response.experienceLevel === ExperienceLevel.HIGH) {
            this._router.navigate(['/' + APP_ROUTES.TRAINING]);
          } else {
            this._router.navigate(['/' + APP_ROUTES.PREDICTION]);
          }
        },
        error: (error) => {
          console.error('Error al registrar usuario: ', error);
          this._notificationService.showNotification(
            'Error al registrar usuario: ' + error.error.detail,
            'Cerrar',
            3000,
          );
        },
      });
    }
  }
}
