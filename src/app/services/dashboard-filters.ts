import { DataQuery, FieldType, FilterOperator, RuntimeFilter } from '../models/query';
import { DashboardWidget, FilterDef, FilterValue } from './dashboard-data';
import { conditionKey, fieldValues, queryFields } from './query-engine';

const UNIVERSAL = ['', 'tous', 'toutes'];

/** Périodes proposées par un filtre « période » ; l'exercice fiscal est l'année civile. */
export const PERIODS = [
  'Toutes', 'Aujourd’hui', 'Mois en cours', 'Mois précédent',
  'Trimestre en cours', 'Trimestre précédent', 'Exercice N', 'Exercice N-1',
];

/** Premier et dernier jour d'une période, d'après la date du jour : « 2026-07-01,2026-07-31 ». */
export function periodRange(period: string, today = new Date()): string {
  const year = today.getFullYear();
  const month = today.getMonth();
  const quarter = month - (month % 3);
  // Date.UTC accepte le mois -1 (décembre d'avant) et le jour 0 (dernier jour du mois d'avant)
  const range = (from: number, months: number) =>
    [Date.UTC(year, from, 1), Date.UTC(year, from + months, 0)]
      .map((ms) => new Date(ms).toISOString().slice(0, 10))
      .join(',');
  switch (period) {
    case 'Aujourd’hui': {
      const day = new Date(Date.UTC(year, month, today.getDate())).toISOString().slice(0, 10);
      return `${day},${day}`;
    }
    case 'Mois en cours': return range(month, 1);
    case 'Mois précédent': return range(month - 1, 1);
    case 'Trimestre en cours': return range(quarter, 3);
    case 'Trimestre précédent': return range(quarter - 3, 3);
    case 'Exercice N': return range(0, 12);
    case 'Exercice N-1': return range(-12, 12);
    default: return ',';
  }
}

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
  if (f.type !== 'daterange' && f.type !== 'range') return values.join(', ');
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
    case 'period':
      return { fieldId, operator: 'between', value: periodRange(values[0]) };
    case 'daterange':
    case 'range':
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
    (g) => g.conditionKey || (!g.excludedWidgets?.includes(w.id) && !own.some((f) => f.fieldId === g.fieldId)),
  );
  return [...applied, ...own];
}

/** Filtre laissé au choix du lecteur : critère de requête ou filtre propre à un widget. */
export interface ReaderFilter {
  key: string;
  label: string;
  /** Titre(s) des widgets concernés */
  scope: string;
  operator: FilterOperator;
  type: FieldType;
  /** Valeurs proposées ; vide = saisie libre */
  options: string[];
  defaultValue: string;
}

export const widgetFilterKey = (w: DashboardWidget, index: number) =>
  `${w.id}/${index}/${w.filters?.[index].fieldId}`;

/** Rassemble les filtres paramétrables d'un tableau de bord, sans doublon si une requête sert plusieurs fois. */
export function readerFilters(
  widgets: DashboardWidget[],
  find: (id: string | undefined) => DataQuery | undefined,
): ReaderFilter[] {
  const list = new Map<string, ReaderFilter>();
  const add = (key: string, w: DashboardWidget, query: DataQuery, f: RuntimeFilter) => {
    const known = list.get(key);
    if (known) {
      known.scope += ', ' + w.title;
      return;
    }
    const field = queryFields(query).find((x) => x.id === f.fieldId);
    if (!field) return;
    const exact = f.operator === 'eq' || f.operator === 'neq';
    list.set(key, {
      key,
      label: field.label,
      scope: w.title,
      operator: f.operator,
      type: field.type,
      options: exact && field.type === 'text' ? fieldValues(field.id) : [],
      defaultValue: f.value,
    });
  };
  for (const w of widgets) {
    const query = find(w.queryId);
    if (!query) continue;
    query.conditions.forEach((c, i) => c.parametric && add(conditionKey(query, i), w, query, c));
    w.filters?.forEach((f, i) => f.parametric && add(widgetFilterKey(w, i), w, query, f));
  }
  return [...list.values()];
}

/** Remplace les valeurs des filtres d'un widget par celles que le lecteur a choisies. */
export function withReaderValues(w: DashboardWidget, values: Record<string, string>): DashboardWidget {
  if (!w.filters?.some((f) => f.parametric)) return w;
  return {
    ...w,
    filters: w.filters.map((f, i) => (f.parametric ? { ...f, value: values[widgetFilterKey(w, i)] ?? f.value } : f)),
  };
}
