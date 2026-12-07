import { Component, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { LoginDirective } from './login.directive';
import { ReactiveFormsModule } from '@angular/forms';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from '../../core/services/auth/auth.service';
import { Router } from '@angular/router';
import { ExperienceLevel, LoginRequestDTO } from '../../core/interfaces/auth.interface';
import { NotificationService } from '../../core/services/notification.service';
import { APP_ROUTES } from '../../app.routes';

@Component({
  selector: 'app-login',
  imports: [MatCardModule, ReactiveFormsModule, MatInputModule, MatIconModule, MatButtonModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login extends LoginDirective {
  private _authService = inject(AuthService);
  private _router = inject(Router);
  private _notificationService = inject(NotificationService);

  hidePassword = true;

  onSubmit() {
    const formValue = this.loginForm.getRawValue();

    const credentials: LoginRequestDTO = {
      email: formValue.email ?? '',
      password: formValue.password ?? '',
    };

    this._authService.login(credentials).subscribe({
      next: (response) => {
        if (response.name) {
          localStorage.setItem('userName', response.name);
        }
        if (response.experience_level) {
          localStorage.setItem('experienceLevel', response.experience_level);
        }

        if (response.experience_level === ExperienceLevel.HIGH) {
          this._router.navigate(['/' + APP_ROUTES.TRAINING]);
        } else {
          this._router.navigate(['/' + APP_ROUTES.PREDICTION]);
        }
      },
      error: (error) => {
        console.error('Error al hacer login: ', error);
        this._notificationService.showNotification(error.error.detail, 'Cerrar', 3000);
      },
    });
  }
}
