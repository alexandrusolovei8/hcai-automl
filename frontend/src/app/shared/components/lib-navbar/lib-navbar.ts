import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { ThemeService } from '../../../core/theme/theme.service';

export interface NavLink {
  path: string;
  label: string;
  icon: string;
}

/** Side navigation for the signed-in area; it becomes a top bar on narrow screens. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-navbar',
  imports: [MatIconModule, RouterModule],
  templateUrl: './lib-navbar.html',
  styleUrl: './lib-navbar.scss',
})
export class LibNavbar {
  private readonly _theme = inject(ThemeService);
  readonly isDark = computed(() => this._theme.mode() === 'dark');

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

  readonly links: NavLink[] = [
    { path: '/inicio', label: 'Inicio', icon: 'home' },
    { path: '/entrenamiento', label: 'Nuevo entrenamiento', icon: 'model_training' },
    { path: '/experimentos', label: 'Mis experimentos', icon: 'compare_arrows' },
    { path: '/prediccion', label: 'Predecir', icon: 'insights' },
    { path: '/ayuda', label: 'Glosario y ayuda', icon: 'help_outline' },
  ];
}
