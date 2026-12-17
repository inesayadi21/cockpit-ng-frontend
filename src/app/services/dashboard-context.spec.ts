import { contextField, contextFilters, makeContext, readNavigationState } from './dashboard-context';
import { DEMO_QUERIES } from './demo-data';
import { displayTable } from './query-engine';

const query = (id: string) => DEMO_QUERIES.find((q) => q.id === id)!;

describe('Navigation avec contexte', () => {
  it('filtre les factures à partir d’un client cliqué dans le tableau des clients', () => {
    const clients = query('q-encours');
    const row = displayTable(clients).rows[0];
    const context = makeContext(contextField(clients, 'c-nom'), row['c-nom']);
    const factures = query('q-ca-mensuel');
    const filtered = displayTable(factures, contextFilters(context)).rows;
    const expected = displayTable(factures).rows.filter((r) => r['f-client'] === row['c-nom']);
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered).toEqual(expected);
  });

  it('ne transmet pas un champ transformé', () => {
    const q = structuredClone(query('q-encours'));
    q.transformations = [{ id: 't', type: 'uppercase', fieldId: 'c-nom' }];
    expect(contextField(q, 'c-nom')?.id).not.toBe('c-nom');
  });

  it('ignore un historique qui n’a pas la bonne forme', () => {
    expect(readNavigationState(null)).toEqual({ trail: [], context: undefined });
    expect(readNavigationState({ trail: 'x', context: { fieldId: 1 } })).toEqual({ trail: [], context: undefined });
  });
});
