import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * Read-only progress header for a multi-step flow: which step you are on,
 * which ones are done. Navigation stays in the page's own buttons.
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-step-indicator',
  imports: [MatIconModule],
  template: `
    <nav class="steps" aria-label="Pasos del entrenamiento">
      <ol>
        @for (step of steps; track step; let i = $index) {
          <li
            class="step"
            [class.is-done]="i + 1 < current"
            [class.is-current]="i + 1 === current"
            [attr.aria-current]="i + 1 === current ? 'step' : null"
          >
            <span class="bubble" aria-hidden="true">
              @if (i + 1 < current) {
                <mat-icon>check</mat-icon>
              } @else {
                {{ i + 1 }}
              }
            </span>
            <span class="label">
              {{ step }}
              @if (i + 1 < current) {
                <span class="visually-hidden">(completado)</span>
              }
            </span>
          </li>
        }
      </ol>
    </nav>
  `,
  styleUrl: './lib-step-indicator.scss',
})
export class LibStepIndicator {
  @Input({ required: true }) steps: string[] = [];
  /** 1-based index of the current step. */
  @Input() current = 1;
}
