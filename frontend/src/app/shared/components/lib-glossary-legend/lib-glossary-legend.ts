import { Component, inject, OnInit } from '@angular/core';
import { GlossaryTerms } from '../../../core/interfaces/glossary.interface';
import { GlossaryService } from '../../../core/services/glossary/glossary.service';
import { MatButtonModule } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenavModule } from '@angular/material/sidenav';

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-glossary-legend',
  standalone: true,
  imports: [MatButtonModule, MatExpansionModule, MatIconModule, MatSidenavModule],
  templateUrl: './lib-glossary-legend.html',
  styleUrl: './lib-glossary-legend.scss',
})
export class LibGlossaryLegend implements OnInit {
  currentUserExperienceLevel: string | null = localStorage.getItem('experienceLevel');
  terms: GlossaryTerms[] = [];
  loading = false;
  error: string | null = null;
  isOpen = false;

  _glossaryService: GlossaryService = inject(GlossaryService);

  ngOnInit(): void {
    if (this.currentUserExperienceLevel) {
      this._loadGlossary(this.currentUserExperienceLevel);
    }
  }

  toggleGlossary(): void {
    this.isOpen = !this.isOpen;
  }

  closeGlossary(): void {
    this.isOpen = false;
  }

  private _loadGlossary(expertLevel: string) {
    this.loading = true;
    this.error = null;

    this._glossaryService.getGlossary(expertLevel).subscribe({
      next: (data) => {
        this.terms = data;
        this.loading = false;

        console.log('Términos cargados:', this.terms);
      },
      error: (err) => {
        this.error = 'Error cargando términos';
        this.loading = false;
        console.error(err);
      },
    });
  }
}
