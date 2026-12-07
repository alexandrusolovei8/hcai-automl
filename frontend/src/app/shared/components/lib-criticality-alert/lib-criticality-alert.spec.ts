import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibCriticalityAlert } from './lib-criticality-alert';

describe('LibCriticalityAlert', () => {
  let component: LibCriticalityAlert;
  let fixture: ComponentFixture<LibCriticalityAlert>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibCriticalityAlert]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibCriticalityAlert);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
