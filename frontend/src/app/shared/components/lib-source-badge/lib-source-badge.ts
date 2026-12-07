import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SourceKind, sourceBadge } from '../../../core/utils/model-insights';

/** Says where a piece of information comes from: the model (AI), the user or OpenML. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-source-badge',
  imports: [MatIconModule, MatTooltipModule],
  template: `
    <span
      class="source-badge source-badge--{{ badge.kind }}"
      [matTooltip]="badge.description"
      tabindex="0"
      [attr.aria-label]="badge.label + '. ' + badge.description"
    >
      <mat-icon aria-hidden="true">{{ badge.icon }}</mat-icon
      >{{ badge.label }}
    </span>
  `,
  styleUrl: './lib-source-badge.scss',
})
export class LibSourceBadge {
  @Input() kind: SourceKind = 'ai';
  @Input() openmlTaskId: number | null = null;

  get badge() {
    return sourceBadge(this.kind, this.openmlTaskId);
  }
}
