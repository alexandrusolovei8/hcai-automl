import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { filter, switchMap } from 'rxjs';
import { ApiToken } from '../../../core/interfaces/api-token.interface';
import { ApiTokensService } from '../../../core/services/api-tokens/api-tokens.service';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { confirmAction } from '../lib-confirm-dialog/lib-confirm-dialog';

/** "Acceso para asistentes": create and revoke the tokens the MCP server uses. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'lib-api-tokens',
  imports: [
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  templateUrl: './lib-api-tokens.html',
  styleUrl: './lib-api-tokens.scss',
})
export class LibApiTokens implements OnInit {
  private readonly _service = inject(ApiTokensService);
  private readonly _dialog = inject(MatDialog);
  private readonly _destroyRef = inject(DestroyRef);

  readonly tokens = signal<ApiToken[]>([]);
  readonly newSecret = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly copied = signal(false);
  name = '';

  ngOnInit(): void {
    this._load();
  }

  create(): void {
    const name = this.name.trim();
    if (!name || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this._service
      .create(name)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: ({ token, secret }) => {
          this.tokens.update((list) => [token, ...list]);
          this.newSecret.set(secret);
          this.copied.set(false);
          this.name = '';
          this.busy.set(false);
        },
        error: (err) => {
          this.error.set(apiErrorMessage(err, 'No se pudo crear el token.'));
          this.busy.set(false);
        },
      });
  }

  async copySecret(): Promise<void> {
    const secret = this.newSecret();
    if (!secret || !navigator.clipboard) return;
    await navigator.clipboard.writeText(secret);
    this.copied.set(true);
  }

  hideSecret(): void {
    this.newSecret.set(null);
  }

  revoke(token: ApiToken): void {
    confirmAction(this._dialog, {
      title: 'Revocar token',
      message: `«${token.name}» dejará de funcionar al momento. Los asistentes que lo usen perderán el acceso.`,
      confirmLabel: 'Revocar',
      destructive: true,
    })
      .pipe(
        filter(Boolean),
        switchMap(() => this._service.revoke(token.id)),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe({
        next: () => this.tokens.update((list) => list.filter((t) => t.id !== token.id)),
        error: (err) => this.error.set(apiErrorMessage(err, 'No se pudo revocar el token.')),
      });
  }

  private _load(): void {
    this._service
      .list()
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: (tokens) => this.tokens.set(tokens),
        error: (err) => this.error.set(apiErrorMessage(err, 'No se pudieron cargar los tokens.')),
      });
  }
}
