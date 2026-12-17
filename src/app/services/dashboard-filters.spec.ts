import { FilterDef } from './dashboard-data';
import { toRuntimeFilters, widgetFilters } from './dashboard-filters';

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
});
