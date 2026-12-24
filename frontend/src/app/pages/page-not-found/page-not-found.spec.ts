import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { PageNotFound } from './page-not-found';

describe('PageNotFound', () => {
  it('explains the problem in Spanish and offers a way home', async () => {
    await TestBed.configureTestingModule({
      imports: [PageNotFound],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(PageNotFound);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('h1')?.textContent).toContain('No encontramos esta página');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/');
  });
});
