import { FilterDef } from './dashboard-data';
import { periodRange, readerFilters, toRuntimeFilters, widgetFilters, withReaderValues } from './dashboard-filters';
import { DEMO_QUERIES } from './demo-data';
import { detailRows, matches } from './query-engine';

const filter = (patch: Partial<FilterDef>): FilterDef => ({
  id: 'f', label: 'F', type: 'select', options: [], value: '', fieldId: 'champ', ...patch,
});

describe('Filtres du tableau de bord', () => {
  it('ignore « Toutes », les listes vides et les filtres non liés à un champ', () => {
    expect(
      toRuntimeFilters([
        filter({ value: 'Toutes' }),
        filter({ type: 'multiselect', value: [] }),
        filter({ type: 'daterange', value: ',' }),
        filter({ value: 'Tunis', fieldId: undefined }),
      ]),
    ).toEqual([]);
  });

  it('traduit une période nommée en intervalle de dates', () => {
    const f = filter({ value: 'Exercice N', valueMap: { 'Exercice N': ['2026-01-01', '2026-12-31'] } });
    expect(toRuntimeFilters([f])).toEqual([
      { fieldId: 'champ', operator: 'between', value: '2026-01-01,2026-12-31' },
    ]);
  });

  it('calcule les périodes à partir de la date du jour, même en début d’année', () => {
    const january = new Date(2026, 0, 15);
    expect(periodRange('Mois en cours', january)).toBe('2026-01-01,2026-01-31');
    expect(periodRange('Mois précédent', january)).toBe('2025-12-01,2025-12-31');
    expect(periodRange('Trimestre précédent', january)).toBe('2025-10-01,2025-12-31');
    expect(periodRange('Exercice N-1', january)).toBe('2025-01-01,2025-12-31');
    expect(periodRange('Mois en cours', new Date(2028, 1, 29))).toBe('2028-02-01,2028-02-29');
    expect(periodRange('Aujourd’hui', new Date(2026, 6, 3, 0, 30))).toBe('2026-07-03,2026-07-03');
  });

  it('accepte une plage de nombres, même ouverte d’un côté', () => {
    const [range] = toRuntimeFilters([filter({ type: 'range', value: '100,' })]);
    expect(range).toEqual({ fieldId: 'champ', operator: 'between', value: '100,' });
    expect(matches(150, 'between', range.value)).toBe(true);
    expect(matches(50, 'between', range.value)).toBe(false);
    expect(toRuntimeFilters([filter({ type: 'period', value: 'Toutes' })])).toEqual([]);
  });

  it('donne la priorité au filtre du widget sur le filtre global', () => {
    const own = { fieldId: 'champ', operator: 'eq' as const, value: 'Sfax' };
    const widget = { id: 'w', kind: 'bar' as const, title: '', col: 1, row: 1, width: 1, height: 1, filters: [own] };
    const other = { fieldId: 'autre', operator: 'eq' as const, value: 'x' };
    const global = { fieldId: 'champ', operator: 'eq' as const, value: 'Tunis' };
    expect(widgetFilters(widget, [global, other])).toEqual([other, own]);
  });

  it('épargne les widgets exclus du filtre global', () => {
    const [global] = toRuntimeFilters([filter({ value: 'Tunis', excludedWidgets: ['w'] })]);
    const widget = { id: 'w', kind: 'bar' as const, title: '', col: 1, row: 1, width: 1, height: 1 };
    expect(widgetFilters(widget, [global])).toEqual([]);
    expect(widgetFilters({ ...widget, id: 'autre' }, [global])).toEqual([global]);
  });

  it('laisse le lecteur changer les filtres paramétrables, de requête et de widget', () => {
    const query = structuredClone(DEMO_QUERIES.find((q) => q.id === 'q-ca-mensuel')!);
    query.conditions[0].parametric = true;
    const widget = {
      id: 'w', kind: 'bar' as const, title: 'CA', col: 1, row: 1, width: 1, height: 1, queryId: query.id,
      filters: [{ fieldId: 'f-client', operator: 'eq' as const, value: 'STE Medina', parametric: true }],
    };
    const [status, client] = readerFilters([widget, { ...widget, id: 'w2', title: 'Autre', filters: [] }], () => query);
    expect(status).toMatchObject({ label: 'Statut', scope: 'CA, Autre', defaultValue: 'Validée' });
    expect(status.options).toContain('En attente');
    expect(withReaderValues(widget, { [client.key]: 'Autre client' }).filters![0].value).toBe('Autre client');
    expect(withReaderValues(widget, {}).filters![0].value).toBe('STE Medina');

    const count = (value?: string) =>
      detailRows(query, value === undefined ? [] : [{ fieldId: '', operator: 'eq', value, conditionKey: status.key }]).length;
    expect(count('En attente')).not.toBe(count());
    expect(count('')).toBeGreaterThan(count());
  });
});
