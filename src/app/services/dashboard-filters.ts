import { RuntimeFilter } from '../models/query';
import { DashboardWidget, FilterDef, FilterValue } from './dashboard-data';

const UNIVERSAL = ['', 'tous', 'toutes'];

function usefulValues(value: FilterValue): string[] {
  return (Array.isArray(value) ? value : [value])
    .map((v) => v.trim())
    .filter((v) => !UNIVERSAL.includes(v.toLowerCase()));
}

/** Un filtre est actif s'il vise un champ et que sa valeur n'est pas « Tous / Toutes ». */
export function isActive(f: FilterDef): boolean {
  return !!f.fieldId && usefulValues(f.value).some((v) => v !== ',');
}

/** Texte affiché dans « Filtres appliqués ». */
export function filterText(f: FilterDef): string {
  const values = usefulValues(f.value);
  if (f.type !== 'daterange') return values.join(', ');
  const [start, end] = values[0].split(',');
  return `${start || '…'} → ${end || '…'}`;
}

/** Traduit les choix de l'utilisateur en conditions compréhensibles par le moteur de requêtes. */
export function toRuntimeFilters(filters: FilterDef[]): RuntimeFilter[] {
  return filters.filter(isActive).map((f) => ({
    ...toRuntimeFilter(f),
    ...(f.excludedWidgets?.length && { excludedWidgets: f.excludedWidgets }),
  }));
}

function toRuntimeFilter(f: FilterDef): RuntimeFilter {
  const fieldId = f.fieldId!;
  const values = usefulValues(f.value);
  switch (f.type) {
    case 'daterange':
      return { fieldId, operator: 'between', value: values[0] };
    case 'text':
      return { fieldId, operator: 'contains', value: values[0] };
    case 'multiselect':
      return { fieldId, operator: 'in', value: values.map((v) => f.valueMap?.[v] ?? v).join(',') };
    default: {
      // Une option peut représenter une période : « Exercice N » → du 1er janvier au 31 décembre
      const mapped = f.valueMap?.[values[0]] ?? values[0];
      return { fieldId, operator: Array.isArray(mapped) ? 'between' : 'eq', value: String(mapped) };
    }
  }
}

/** Filtres d'un widget : en cas de conflit sur un champ, le filtre du widget l'emporte (cahier §6.2). */
export function widgetFilters(w: DashboardWidget, globals: RuntimeFilter[]): RuntimeFilter[] {
  const own = (w.filters ?? []).filter((f) => f.fieldId && f.value.trim());
  const applied = globals.filter(
    (g) => !g.excludedWidgets?.includes(w.id) && !own.some((f) => f.fieldId === g.fieldId),
  );
  return [...applied, ...own];
}
