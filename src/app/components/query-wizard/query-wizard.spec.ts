import { ComponentFixture, TestBed } from '@angular/core/testing';

import { QueryWizard } from './query-wizard';
import { DataQuery } from '../../models/query';
import { DEMO_QUERIES } from '../../services/demo-data';
import { QueryStore } from '../../services/query-store';
import { account } from '../../services/api';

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

  it('ne propose « Partagée » qu’à l’administrateur quand le serveur est branché', async () => {
    const choices = () => [...fixture.nativeElement.querySelectorAll('.choice strong')].map((e: Element) => e.textContent?.trim());
    try {
      account.set({ id: 'karim', name: 'Karim', team: null, admin: false } as never);
      fixture.detectChanges();
      expect(choices()).toEqual(['Personnelle']);
      account.set({ id: 'sonia', name: 'Sonia', team: null, admin: true } as never);
      fixture.detectChanges();
      expect(choices()).toEqual(['Personnelle', 'Partagée']);
    } finally {
      account.set(null);
    }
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
      expect(wizard.transforms()[0]).toEqual({ type: 'Calcul (× valeur)', field: 'Factures.f-montant', param: '1,19' });
      expect(content(wizard.definition())).toEqual(content(query));
    });

    it('retire une formule seulement si une de ses sources disparaît', async () => {
      const wizard = await open(DEMO_QUERIES[4]);
      wizard.toggleSource('Clients');
      expect(wizard.transforms().length).toBe(2);
      wizard.toggleSource(wizard.sources()[1]); // paiements, utilisés par la formule
      expect(wizard.transforms().map((t) => t.type)).toEqual(['Format']);
    });

    it('affiche les formules avec le nom des champs et refuse un calcul incorrect', async () => {
      const wizard = await open(DEMO_QUERIES[4]);
      expect(wizard.transforms()[0].param).toBe('[Montant TTC] - [Montant payé]');

      wizard.setTransform(0, 'param', '([Montant TTC] - [Montant payé]) * 0,5');
      expect(wizard.canSave()).toBe(true);
      expect(wizard.definition().transformations[0].formula).toBe('(f-montant - p-montant) * 0.5');

      for (const wrong of ['[Inconnu] * 2', '[Montant TTC] -', 'Montant TTC * 2', '']) {
        wizard.setTransform(0, 'param', wrong);
        expect(wizard.canSave()).toBe(false);
      }
    });

    it('combine les critères avec OU', async () => {
      const wizard = await open(DEMO_QUERIES[0]);
      wizard.addFilter();
      wizard.setFilter(1, 'field', 'Factures.f-statut');
      wizard.setFilter(1, 'value', 'En attente');
      expect(wizard.finalPreview().rows.length).toBe(0);
      wizard.setFilter(1, 'logical', 'OR');
      expect(wizard.finalPreview().rows.length).toBe(7);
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
