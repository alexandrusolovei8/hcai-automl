import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-info-card',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './lib-info-card.html',
  styleUrl: './lib-info-card.scss',
})
export class LibInfoCard {
  @Input() title = '';
  @Input() lead = '';
  @Input() message = '';
  @Input() icon: string | null = null;
  // CSS colours; the defaults are design tokens (styles/_colors.scss).
  @Input() accentColor = 'var(--hc-primary-color)';
  @Input() backgroundColor = 'var(--hc-bg-white)';
  @Input() textColor = 'var(--hc-text-color-info)';
  @Input() size: 'md' | 'lg' = 'md';
}
