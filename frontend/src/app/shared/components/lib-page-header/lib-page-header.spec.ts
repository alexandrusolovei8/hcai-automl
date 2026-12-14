import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LibPageHeader } from './lib-page-header';

describe('LibPageHeader', () => {
  it('links the glossary hint to the help page', () => {
    TestBed.configureTestingModule({
      imports: [LibPageHeader],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(LibPageHeader);
    fixture.componentRef.setInput('showHelp', true);
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector('.help-message a');
    expect(link?.textContent?.trim()).toBe('glosario');
    expect(link?.getAttribute('href')).toBe('/ayuda');
  });
});
