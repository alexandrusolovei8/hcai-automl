import { Component, computed, input } from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { findBuiltInTerm } from '../../../core/utils/glossary-terms';

/**
 * A technical term with its definition on hover and on keyboard focus.
 * Unknown terms render as plain text, so wrapping a term never breaks a screen.
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-term',
  standalone: true,
  imports: [MatTooltipModule],
  template: `@if (entry(); as e) {
      <span
        class="term"
        tabindex="0"
        [matTooltip]="e.definition"
        matTooltipPosition="above"
        [attr.aria-label]="label() + '. ' + e.definition"
        >{{ label() }}</span
      >
    } @else {
      {{ label() }}
    }`,
  styleUrl: './lib-term.scss',
})
export class LibTerm {
  /** Text shown on screen. */
  readonly label = input.required<string>();
  /** Glossary key when it differs from the label (e.g. label "AUC" → key "auc"). */
  readonly key = input<string>('');

  readonly entry = computed(() => findBuiltInTerm(this.key() || this.label()));
}
