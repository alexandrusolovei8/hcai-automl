import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { LibNavbar } from './lib-navbar';

describe('LibNavbar', () => {
  let component: LibNavbar;
  let fixture: ComponentFixture<LibNavbar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibNavbar],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(LibNavbar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
