import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-page-header',
  standalone: true,
  imports: [MatIconModule, RouterLink],
  templateUrl: './lib-page-header.html',
  styleUrl: './lib-page-header.scss',
})
export class LibPageHeader {
  @Input() title = '';
  @Input() subtitle = '';
  @Input() showHelp = false;
  @Input() helpText = 'Recuerda que puedes consultar el';
  @Input() helpHighlight = 'glosario';
  @Input() helpTextAfter =
    'si tienes alguna duda sobre los términos técnicos utilizados en esta sección.';
}
