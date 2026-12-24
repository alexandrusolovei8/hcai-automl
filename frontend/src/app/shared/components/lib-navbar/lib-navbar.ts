import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter } from 'rxjs';
import { ExperienceLevel } from '../../../core/interfaces/auth.interface';
import { AuthService } from '../../../core/services/auth/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { TrainingMonitorService } from '../../../core/services/training-monitor/training-monitor.service';
import { ThemeService } from '../../../core/theme/theme.service';
import { apiErrorMessage } from '../../../core/utils/api-error';

export interface NavLink {
  path: string;
  label: string;
  icon: string;
}

export interface LevelOption {
  level: ExperienceLevel;
  hint: string;
}

/**
 * Side navigation of the signed-in area, with the account: experience level,
 * theme and sign out. It becomes a top bar on narrow screens.
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-navbar',
  imports: [MatDividerModule, MatIconModule, MatMenuModule, RouterModule],
  templateUrl: './lib-navbar.html',
  styleUrl: './lib-navbar.scss',
})
export class LibNavbar implements OnInit {
  private readonly _theme = inject(ThemeService);
  private readonly _auth = inject(AuthService);
  private readonly _notifications = inject(NotificationService);
  private readonly _monitor = inject(TrainingMonitorService);
  private readonly _router = inject(Router);
  private readonly _destroyRef = inject(DestroyRef);

  readonly isDark = computed(() => this._theme.mode() === 'dark');
  readonly userName = this._auth.userName;
  readonly initial = computed(() => (this.userName() ?? '?').trim().charAt(0).toUpperCase());
  readonly level = computed(() => this._auth.getUserExpLevel());
  readonly isSavingLevel = signal(false);
  readonly running = this._monitor.running;

  readonly links: NavLink[] = [
    { path: '/inicio', label: 'Inicio', icon: 'home' },
    { path: '/entrenamiento', label: 'Nuevo entrenamiento', icon: 'model_training' },
    { path: '/experimentos', label: 'Mis experimentos', icon: 'compare_arrows' },
    { path: '/prediccion', label: 'Predecir', icon: 'insights' },
    { path: '/ayuda', label: 'Glosario y ayuda', icon: 'help_outline' },
  ];

  readonly levelOptions: LevelOption[] = [
    { level: ExperienceLevel.LOW, hint: 'Lo esencial, con explicaciones sencillas' },
    { level: ExperienceLevel.MEDIUM, hint: 'Lo mismo, con las cifras de cada explicación' },
    { level: ExperienceLevel.HIGH, hint: 'Todas las opciones y los nombres técnicos' },
  ];

  constructor() {
    this._destroyRef.onDestroy(() => this._monitor.stop());
  }

  ngOnInit(): void {
    this._monitor.refresh();
    this._router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe(() => this._monitor.refresh());
  }

  /**
   * With <base href="/"> a plain "#main-content" link would navigate to the
   * landing page, so move the focus by hand.
   */
  skipToContent(event: Event, main: HTMLElement): void {
    event.preventDefault();
    main.focus();
  }

  toggleTheme(): void {
    this._theme.toggle();
  }

  setLevel(level: ExperienceLevel): void {
    if (level === this.level() || this.isSavingLevel()) return;
    this.isSavingLevel.set(true);
    this._auth
      .updateExperienceLevel(level)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: () => {
          this.isSavingLevel.set(false);
          this._notifications.showNotification(
            `Ahora ves la interfaz con el nivel ${level}.`,
            'Cerrar',
            3000,
          );
        },
        error: (error) => {
          this.isSavingLevel.set(false);
          this._notifications.showNotification(
            apiErrorMessage(error, 'No se pudo cambiar el nivel. Inténtalo de nuevo.'),
            'Cerrar',
            4000,
          );
        },
      });
  }

  logout(): void {
    this._auth.logout();
  }
}
