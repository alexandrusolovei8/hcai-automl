import { Component, Input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-page-card',
  standalone: true,
  imports: [MatCardModule],
  templateUrl: './lib-page-card.html',
  styleUrl: './lib-page-card.scss',
})
export class LibPageCard {
  @Input() title: string | null = null;
  @Input() showActions = false;
}
