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
  @Input() accentColor = '#3f51b5';
  @Input() backgroundColor = '#ffffff';
  @Input() textColor = '#333333';
  @Input() size: 'md' | 'lg' = 'md';
}
