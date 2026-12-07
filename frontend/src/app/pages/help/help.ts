import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AuthService } from '../../core/services/auth/auth.service';
import { GlossaryService } from '../../core/services/glossary/glossary.service';
import { BUILT_IN_GLOSSARY, GlossaryEntry, normalizeTerm } from '../../core/utils/glossary-terms';
import { LibPageHeader } from '../../shared/components/lib-page-header/lib-page-header';

/** Built-in terms first; stored terms whose name is not already covered are added after. */
export function mergeGlossaries(
  builtIn: GlossaryEntry[],
  stored: { term: string; definition: string }[],
): GlossaryEntry[] {
  const known = new Set(
    builtIn.flatMap((e) => [e.term, ...(e.aliases ?? [])]).map((t) => normalizeTerm(t)),
  );
  const extra = stored.filter((e) => !known.has(normalizeTerm(e.term)));
  return [...builtIn, ...extra].sort((a, b) => a.term.localeCompare(b.term, 'es'));
}

export function filterGlossary(entries: GlossaryEntry[], query: string): GlossaryEntry[] {
  const q = normalizeTerm(query);
  if (!q) return entries;
  return entries.filter((e) =>
    [e.term, e.definition, ...(e.aliases ?? [])].some((t) => normalizeTerm(t).includes(q)),
  );
}

/** "Glosario y ayuda": searchable list of every technical term the app uses. */
@Component({
  selector: 'app-help',
  imports: [LibPageHeader, MatFormFieldModule, MatIconModule, MatInputModule],
  templateUrl: './help.html',
  styleUrl: './help.scss',
})
export class Help implements OnInit {
  private readonly _glossary = inject(GlossaryService);
  private readonly _auth = inject(AuthService);
  private readonly _destroyRef = inject(DestroyRef);

  readonly query = signal('');
  private readonly _entries = signal<GlossaryEntry[]>(mergeGlossaries(BUILT_IN_GLOSSARY, []));
  readonly visible = computed(() => filterGlossary(this._entries(), this.query()));

  ngOnInit(): void {
    const level = this._auth.getUserExpLevel();
    if (!level) return;
    this._glossary
      .getGlossary(level)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: (stored) => this._entries.set(mergeGlossaries(BUILT_IN_GLOSSARY, stored)),
        // The built-in terms are enough on their own; nothing to tell the user.
        error: () => undefined,
      });
  }

  onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }
}
