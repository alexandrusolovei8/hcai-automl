import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibConfusionMatrix } from './lib-confusion-matrix';

describe('LibConfusionMatrix', () => {
  let component: LibConfusionMatrix;
  let fixture: ComponentFixture<LibConfusionMatrix>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibConfusionMatrix]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibConfusionMatrix);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
