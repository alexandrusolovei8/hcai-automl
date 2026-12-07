import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import { Chart } from 'chart.js';
import { Subject } from 'rxjs';
import { themeColor } from './theme-colors';

const STORAGE_KEY = 'theme';
export type ThemeMode = 'light' | 'dark';

/**
 * Light / dark mode. The choice is a class on <html> (styles.scss swaps the
 * colour tokens) and is remembered; with no choice yet, the system setting
 * decides. Charts listen to `changes` to redraw with the new colours.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly _document = inject(DOCUMENT);
  private readonly _changes = new Subject<ThemeMode>();

  readonly mode = signal<ThemeMode>('light');
  readonly changes = this._changes.asObservable();

  constructor() {
    this._apply(this._initialMode());
  }

  toggle(): void {
    const next: ThemeMode = this.mode() === 'dark' ? 'light' : 'dark';
    localStorage.setItem(STORAGE_KEY, next);
    this._apply(next);
  }

  private _initialMode(): ThemeMode {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    const prefersDark =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  }

  private _apply(mode: ThemeMode): void {
    this._document.documentElement.classList.toggle('dark-theme', mode === 'dark');
    this.mode.set(mode);
    // Chart.js defaults for text and grid lines, read from the new tokens.
    Chart.defaults.color = themeColor('chart-text');
    Chart.defaults.borderColor = themeColor('chart-grid');
    this._changes.next(mode);
  }
}
