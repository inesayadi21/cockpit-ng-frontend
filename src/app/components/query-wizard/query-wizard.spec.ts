import { ComponentFixture, TestBed } from '@angular/core/testing';

import { QueryWizard } from './query-wizard';

describe('QueryWizard', () => {
  let component: QueryWizard;
  let fixture: ComponentFixture<QueryWizard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QueryWizard],
    }).compileComponents();

    fixture = TestBed.createComponent(QueryWizard);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
