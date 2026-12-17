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

  it('refuse d’enregistrer deux sources non reliées (totaux faux)', () => {
    component.name.set('CA par région');
    component.toggleSource('Factures');
    component.toggleSource('Clients');
    component.selectedFields.set(['Clients.region']);
    expect(component.unlinkedSources()).toEqual(['Clients']);
    expect(component.canSave()).toBe(false);

    component.addRelation();
    expect(component.unlinkedSources()).toEqual([]);
    expect(component.canSave()).toBe(true);
  });
});
