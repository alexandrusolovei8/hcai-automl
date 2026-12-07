import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.removeItem('theme');
    document.documentElement.classList.remove('dark-theme');
    TestBed.resetTestingModule();
  });

  afterEach(() => {
    localStorage.removeItem('theme');
    document.documentElement.classList.remove('dark-theme');
  });

  it('starts in light mode when nothing is saved and the system has no preference', () => {
    const service = TestBed.inject(ThemeService);
    expect(service.mode()).toBe('light');
    expect(document.documentElement.classList.contains('dark-theme')).toBe(false);
  });

  it('restores a saved dark choice', () => {
    localStorage.setItem('theme', 'dark');
    const service = TestBed.inject(ThemeService);
    expect(service.mode()).toBe('dark');
    expect(document.documentElement.classList.contains('dark-theme')).toBe(true);
  });

  it('toggles, remembers the choice and notifies the charts', () => {
    const service = TestBed.inject(ThemeService);
    const seen: string[] = [];
    service.changes.subscribe((mode) => seen.push(mode));

    service.toggle();
    expect(service.mode()).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark-theme')).toBe(true);

    service.toggle();
    expect(service.mode()).toBe('light');
    expect(seen).toEqual(['dark', 'light']);
  });
});
