import { TestBed } from '@angular/core/testing';

import { QueryStore } from './query-store';

describe('QueryStore', () => {
  let service: QueryStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(QueryStore);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
