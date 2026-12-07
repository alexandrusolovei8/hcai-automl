import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibFileUploader } from './lib-file-uploader';

describe('LibFileUploader', () => {
  let component: LibFileUploader;
  let fixture: ComponentFixture<LibFileUploader>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibFileUploader]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LibFileUploader);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
