import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideRouter } from '@angular/router';
import { DatasetConfig } from './dataset-config';

describe('DatasetConfig', () => {
  let component: DatasetConfig;
  let fixture: ComponentFixture<DatasetConfig>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DatasetConfig],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(DatasetConfig);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
