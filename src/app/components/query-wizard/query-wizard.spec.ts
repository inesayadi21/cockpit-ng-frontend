import { ComponentFixture, TestBed } from '@angular/core/testing';

import { QueryWizard } from './query-wizard';
import { DataQuery } from '../../models/query';
import { DEMO_QUERIES } from '../../services/demo-data';
import { QueryStore } from '../../services/query-store';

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

  describe('modification', () => {
    beforeEach(() => localStorage.clear());

    const open = async (query: DataQuery) => {
      const f = TestBed.createComponent(QueryWizard);
      f.componentRef.setInput('query', query);
      await f.whenStable();
      return f.componentInstance;
    };
    // Les identifiants internes sont renumérotés : seul le contenu compte
    const content = ({ id, updatedAt, joins, conditions, transformations, ...rest }: DataQuery) => ({
      ...rest,
      joins: joins.map((x) => ({ ...x, id: '' })),
      conditions: conditions.map((x) => ({ ...x, id: '' })),
      transformations: transformations.map((x) => ({ ...x, id: '' })),
    });

    for (const query of DEMO_QUERIES) {
      it(`rouvre « ${query.name} » sans rien perdre`, async () => {
        const wizard = await open(query);
        expect(content(wizard.definition())).toEqual(content(query));
        expect(wizard.missing()).toEqual([]);
      });
    }

    it('relit les transformations créées par l’assistant', async () => {
      const query: DataQuery = {
        ...DEMO_QUERIES[0],
        transformations: [
          { id: '', type: 'calculated', fieldId: 'f-montant', outputLabel: 'Montant TTC × 1,19', formula: 'f-montant * 1.19' },
          { id: '', type: 'rename', fieldId: 'f-client', outputLabel: 'Société' },
          { id: '', type: 'uppercase', fieldId: 'f-client' },
          { id: '', type: 'filterRows', fieldId: 'f-client', operator: 'contains', value: 'STE' },
        ],
      };
      const wizard = await open(query);
      expect(wizard.transforms().some((t) => t.kept)).toBe(false);
      expect(content(wizard.definition())).toEqual(content(query));
    });

    it('retire une formule seulement si une de ses sources disparaît', async () => {
      const wizard = await open(DEMO_QUERIES[4]);
      wizard.toggleSource('Clients');
      expect(wizard.transforms().length).toBe(2);
      wizard.toggleSource(wizard.sources()[1]); // paiements, utilisés par la formule
      expect(wizard.transforms().map((t) => t.type)).toEqual(['Format']);
    });

    it('met à jour la requête sans changer son identifiant ni en créer une autre', async () => {
      const store = TestBed.inject(QueryStore);
      const before = store.queries().length;
      const wizard = await open(store.find('q-encours')!);
      wizard.name.set('Encours renommés');
      wizard.save();
      expect(store.queries().length).toBe(before);
      expect(store.find('q-encours')?.name).toBe('Encours renommés');
    });
  });
});
