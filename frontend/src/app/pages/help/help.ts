import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AuthService } from '../../core/services/auth/auth.service';
import { GlossaryService } from '../../core/services/glossary/glossary.service';
import { BUILT_IN_GLOSSARY, GlossaryEntry, normalizeTerm } from '../../core/utils/glossary-terms';
import { LibPageHeader } from '../../shared/components/lib-page-header/lib-page-header';

/**
 * Every term once. The stored definitions are written for the user's level, so
 * they replace the built-in ones; stored terms the app does not know are added.
 */
export function mergeGlossaries(
  builtIn: GlossaryEntry[],
  stored: { term: string; definition: string }[],
): GlossaryEntry[] {
  const byName = new Map(stored.map((e) => [normalizeTerm(e.term), e]));
  const merged = builtIn.map((entry) => {
    const names = [entry.term, ...(entry.aliases ?? [])].map((t) => normalizeTerm(t));
    const own = names.map((name) => byName.get(name)).find((e) => e !== undefined);
    names.forEach((name) => byName.delete(name));
    return own ? { ...entry, definition: own.definition } : entry;
  });
  return [...merged, ...byName.values()].sort((a, b) => a.term.localeCompare(b.term, 'es'));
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
export class Help {
  private readonly _glossary = inject(GlossaryService);
  private readonly _auth = inject(AuthService);

  readonly query = signal('');
  private readonly _entries = signal<GlossaryEntry[]>(mergeGlossaries(BUILT_IN_GLOSSARY, []));
  readonly visible = computed(() => filterGlossary(this._entries(), this.query()));

  constructor() {
    // Runs again when the user switches level in the navbar.
    effect((onCleanup) => {
      const level = this._auth.getUserExpLevel();
      if (!level) return;
      const request = this._glossary.getGlossary(level).subscribe({
        next: (stored) => this._entries.set(mergeGlossaries(BUILT_IN_GLOSSARY, stored)),
        // The built-in terms are enough on their own; nothing to tell the user.
        error: () => undefined,
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }
}
