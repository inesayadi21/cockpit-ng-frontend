import { DataField, DataQuery, RuntimeFilter } from '../models/query';
import { EQUIVALENT_FIELDS } from './demo-data';
import { Cell, queryFields } from './query-engine';

/**
 * Contexte transmis d'un tableau de bord à un autre (cahier §9.3) :
 * un clic sur la ligne « Sfax Import » ouvre le tableau cible filtré sur ce client.
 */
export interface DashboardContext {
  fieldId: string;
  label: string;
  value: string;
}

/** Une étape du fil d'Ariane : où l'on était, et avec quel contexte. */
export interface TrailStep {
  id: string;
  name: string;
  context?: DashboardContext;
}

export interface NavigationState {
  trail: TrailStep[];
  context?: DashboardContext;
}

/**
 * Champs transmissibles : ceux que la requête renvoie en texte. Un champ transformé est écarté :
 * « SFAX IMPORT » en majuscules ne correspondrait plus aux données d'origine.
 */
export function contextFields(query: DataQuery): DataField[] {
  const changed = query.transformations
    .filter((t) => t.type === 'format' || t.type === 'uppercase')
    .map((t) => t.fieldId);
  const known = queryFields(query);
  return query.selectedFieldIds
    .flatMap((id) => known.find((f) => f.id === id) ?? [])
    .filter((f) => f.type === 'text' && !changed.includes(f.id));
}

/** Champ choisi dans la configuration du widget, sinon le premier possible. */
export function contextField(query: DataQuery, fieldId?: string): DataField | undefined {
  const fields = contextFields(query);
  return fields.find((f) => f.id === fieldId) ?? fields[0];
}

export function makeContext(field: DataField | undefined, value: Cell): DashboardContext | undefined {
  if (!field || value === null || value === undefined || value === '') return undefined;
  return { fieldId: field.id, label: field.label, value: String(value) };
}

/** Un même client s'appelle « Client » dans les factures et « Raison sociale » dans les clients. */
export function contextFilters(context?: DashboardContext): RuntimeFilter[] {
  if (!context) return [];
  const { fieldId, value } = context;
  const ids = EQUIVALENT_FIELDS.find((group) => group.includes(fieldId)) ?? [fieldId];
  return ids.map((id) => ({ fieldId: id, operator: 'eq', value }));
}

/** Lit l'état rangé par le routeur dans l'historique ; ignore tout ce qui n'a pas la bonne forme. */
export function readNavigationState(state: unknown): NavigationState {
  const s = state as Partial<NavigationState> | null;
  const isContext = (c: unknown): c is DashboardContext =>
    ['fieldId', 'label', 'value'].every((k) => typeof (c as Record<string, unknown> | null)?.[k] === 'string');
  return {
    trail: Array.isArray(s?.trail) ? s.trail.filter((t) => typeof t?.id === 'string') : [],
    context: isContext(s?.context) ? s.context : undefined,
  };
}
