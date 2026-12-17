import { DATA_SOURCES } from './demo-data';

export type FieldType = 'text' | 'number' | 'date';

export interface CatalogField { key: string; label: string; type: FieldType; }
export interface CatalogSource {
  id: string;
  name: string;
  provider: string;
  description: string;
  fields: CatalogField[];
}

/** Catalogue présenté dans l'assistant : une simple vue de DATA_SOURCES (source unique de vérité). */
export const CATALOG: CatalogSource[] = DATA_SOURCES.map((s) => ({
  id: s.id,
  name: s.label,
  provider: s.app,
  description: s.description.replace(/\s*\([^)]*\)$/, ''),
  fields: s.fields.map((f) => ({
    key: f.id,
    label: f.label,
    type: f.type === 'text' || f.type === 'date' ? f.type : 'number',
  })),
}));
