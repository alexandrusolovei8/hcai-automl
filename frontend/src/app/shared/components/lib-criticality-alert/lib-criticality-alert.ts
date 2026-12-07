import { Component, Input } from '@angular/core';
import { LibInfoCard } from '../lib-info-card/lib-info-card';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-criticality-alert',
  standalone: true,
  imports: [LibInfoCard],
  templateUrl: './lib-criticality-alert.html',
  styleUrl: './lib-criticality-alert.scss',
})
export class LibCriticalityAlert {
  @Input() level: string | undefined = '';

  get alertConfig(): {
    lead: string;
    message: string;
    icon: string;
    accentColor: string;
    backgroundColor: string;
  } | null {
    if (this.level === 'high') {
      return {
        // The level is said in words, not only by colour and icon (WCAG 1.4.1).
        lead: 'Criticidad alta. Aviso importante:',
        message:
          'Este modelo trata información de criticidad alta (ej. salud, finanzas legales). Las predicciones mostradas son estimaciones basadas en datos históricos generadas por Inteligencia Artificial y en ningún caso sustituyen el diagnóstico, criterio o consejo de un profesional cualificado.',
        icon: 'error',
        accentColor: 'var(--hc-alert-text)',
        backgroundColor: 'var(--hc-alert-bg)',
      };
    }

    if (this.level === 'medium') {
      return {
        lead: 'Criticidad media. Ten en cuenta:',
        message:
          'Las predicciones de este modelo son orientativas. Dado el nivel de los datos, te recomendamos revisar estos resultados y no automatizar decisiones críticas basándote únicamente en estas predicciones.',
        icon: 'warning',
        accentColor: 'var(--hc-warning-text)',
        backgroundColor: 'var(--hc-warning-bg)',
      };
    }

    return null;
  }
}
