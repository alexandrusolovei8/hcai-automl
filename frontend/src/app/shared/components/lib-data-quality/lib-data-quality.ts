import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import {
  DataQualityReport,
  DataQualityWarning,
} from '../../../core/interfaces/data-quality.interface';

/** Data-quality report of the loaded dataset: warnings first, numbers per column on demand. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-data-quality',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './lib-data-quality.html',
  styleUrl: './lib-data-quality.scss',
})
export class LibDataQuality {
  @Input() report: DataQualityReport | null = null;
  @Input() isLoading = false;
  @Input() hasError = false;
  /** Offer a one-click "exclude" on columns that look like identifiers. */
  @Input() canExclude = false;
  @Output() excludeColumn = new EventEmitter<string>();

  /** Warnings that need a look first, then the informative ones. */
  get warnings(): DataQualityWarning[] {
    const rank = (w: DataQualityWarning) => (w.severity === 'warning' ? 0 : 1);
    return [...(this.report?.warnings ?? [])].sort((a, b) => rank(a) - rank(b));
  }

  get summary(): string {
    if (!this.report) return '';
    const count = this.report.warnings.length;
    const total = this.report.rows.toLocaleString('es-ES');
    const rows = this.report.sampledRows
      ? `Muestra al azar de ${this.report.sampledRows.toLocaleString('es-ES')} de ${total}`
      : total;
    if (count === 0) return `${rows} filas revisadas: no hemos encontrado problemas evidentes.`;
    return `${rows} filas revisadas: ${count === 1 ? '1 aviso' : `${count} avisos`}.`;
  }

  get columnsWithNulls() {
    return (this.report?.columns ?? []).filter((c) => c.nulls > 0);
  }

  count(value: number): string {
    return value.toLocaleString('es-ES');
  }

  percent(fraction: number): string {
    return `${(fraction * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`;
  }

  icon(warning: DataQualityWarning): string {
    return warning.severity === 'warning' ? 'warning_amber' : 'info';
  }
}
