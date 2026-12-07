import { TestBed } from '@angular/core/testing';

import { DatasetConfigService } from './dataset-config.service';

describe('DatasetConfigService', () => {
  let service: DatasetConfigService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(DatasetConfigService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
