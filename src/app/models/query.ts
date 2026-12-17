/** Types du domaine « requêtes » (sources, définition d'une requête, filtres). */

export type FieldType = 'text' | 'number' | 'date' | 'amount' | 'percent';

export interface DataField {
  id: string;
  label: string;
  type: FieldType;
  description?: string;
}

export interface DataSource {
  id: string;
  label: string;
  description: string;
  app: 'ProgesCode' | 'HealthPilot' | 'Care at Home';
  fields: DataField[];
}

export type FilterOperator = 'eq' | 'neq' | 'gt' | 'lt' | 'contains' | 'in' | 'between';
export type Aggregation = 'none' | 'sum' | 'avg' | 'min' | 'max' | 'count';

export interface QueryJoin {
  id: string;
  leftSourceId: string;
  leftFieldId: string;
  type: 'inner' | 'left' | 'right' | 'full';
  rightSourceId: string;
  rightFieldId: string;
}

export interface QueryTransformation {
  id: string;
  type: 'rename' | 'calculated' | 'format' | 'uppercase' | 'filterRows';
  fieldId?: string;
  outputLabel?: string;
  formula?: string;
  format?: 'year' | 'quarter' | 'month' | 'round';
  operator?: FilterOperator;
  value?: string;
}

export interface QueryCondition {
  id: string;
  fieldId: string;
  operator: FilterOperator;
  value: string;
  logical: 'AND' | 'OR';
  /** Paramétrable : proposé au lecteur dans la barre de filtres ; `value` est la valeur par défaut */
  parametric?: boolean;
}

export interface DataQuery {
  id: string;
  name: string;
  description: string;
  shared: boolean;
  sourceIds: string[];
  joins: QueryJoin[];
  selectedFieldIds: string[];
  conditions: QueryCondition[];
  transformations: QueryTransformation[];
  groupByFieldIds: string[];
  aggregation: Aggregation;
  aggregationFieldId?: string;
  /** `fieldId` vaut AGG_COLUMN pour trier sur le résultat de l'agrégation. */
  sort?: { fieldId: string; direction: 'asc' | 'desc' };
  rowLimit: number;
  updatedAt: string;
  /** Donné par le serveur : faux si la requête appartient à quelqu'un d'autre */
  editable?: boolean;
}

/** Filtre appliqué au moment de l'affichage (filtre global ou propre à un widget). */
export interface RuntimeFilter {
  fieldId: string;
  operator: FilterOperator;
  value: string;
  /** Widgets que ce filtre global ne doit pas toucher */
  excludedWidgets?: string[];
  /** Filtre propre à un widget, modifiable par le lecteur */
  parametric?: boolean;
  /** Remplace la valeur d'un critère paramétrable (voir conditionKey) ; vide = critère ignoré */
  conditionKey?: string;
}

export const AGG_COLUMN = 'agg';
