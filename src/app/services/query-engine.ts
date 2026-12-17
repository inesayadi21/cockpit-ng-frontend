import { plural, t } from './i18n';
import {
  AGG_COLUMN,
  Aggregation,
  DataField,
  DataQuery,
  FieldType,
  FilterOperator,
  QueryJoin,
  QueryTransformation,
  RuntimeFilter,
} from '../models/query';
import { DATA_SOURCES, DEMO_SOURCE_ROWS } from './demo-data';

/**
 * Moteur de requêtes (porté du prototype) : des fonctions pures, sans Angular.
 * Ordre du traitement : sources + relations → filtres → transformations → agrégation → tri.
 */

export type Cell = string | number | null | undefined;
export type Row = Record<string, Cell>;

export interface Column {
  id: string;
  label: string;
  type: FieldType;
}
export interface Table {
  cols: Column[];
  rows: Row[];
}
export interface ChartPoint {
  label: string;
  value: number;
}
export interface Matrix {
  labels: string[];
  series: string[];
  /** values[i][j] = valeur de labels[i] pour series[j] */
  values: number[][];
}

const AGG_LABEL: Record<Aggregation, string> = {
  none: 'Somme',
  sum: 'Somme',
  avg: 'Moyenne',
  min: 'Minimum',
  max: 'Maximum',
  count: 'Comptage',
};

/** Finesse de l'axe du temps. */
export type TimeUnit = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface ChartOptions {
  /** Regroupe selon la date de la requête, au lieu de sa première catégorie */
  timeUnit?: TimeUnit;
  /** Séries : deuxième catégorie (par défaut) ou une série par champ numérique */
  series?: 'category' | 'measures';
}

const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

// ---------- Champs ----------

export function queryFields(query: DataQuery): (DataField & { sourceLabel: string })[] {
  return DATA_SOURCES.filter((s) => query.sourceIds.includes(s.id)).flatMap((s) =>
    s.fields.map((f) => ({ ...f, sourceLabel: s.label })),
  );
}

export function sourceSummary(query: DataQuery): string {
  const s = query.sourceIds.length;
  const t = query.transformations.length;
  return (
    plural(s, 'source') + (t ? ` · ${plural(t, 'transformation')}` : '')
  );
}

const isNumeric = (type: FieldType) => type === 'number' || type === 'amount' || type === 'percent';

// ---------- Comparaisons ----------

function dateValue(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

function between(left: Cell, range: string): boolean {
  const [minRaw = '', maxRaw = ''] = range.split(',').map((v) => v.trim());
  const date = dateValue(String(left ?? ''));
  if (date !== null) {
    const min = dateValue(minRaw);
    const max = dateValue(maxRaw);
    return (min === null || date >= min) && (max === null || date <= max);
  }
  const n = Number(left);
  return (minRaw === '' || n >= Number(minRaw)) && (maxRaw === '' || n <= Number(maxRaw));
}

/** « 1 500,5 » → 1500.5 ; « 2026-03-01 » → date comparable. NaN si ce n'est ni l'un ni l'autre. */
function numberOrDate(value: Cell): number {
  if (typeof value === 'number') return value;
  const text = String(value ?? '').replace(/\s/g, '').replace(',', '.');
  if (!text) return NaN;
  const number = Number(text);
  return Number.isNaN(number) ? (dateValue(text) ?? NaN) : number;
}

export function matches(left: Cell, operator: FilterOperator, rawValue: string): boolean {
  const text = String(left ?? '').toLowerCase();
  const value = rawValue.trim().toLowerCase();
  switch (operator) {
    case 'eq':
      return text === value;
    case 'neq':
      return text !== value;
    case 'gt':
      return numberOrDate(left) > numberOrDate(value);
    case 'lt':
      return numberOrDate(left) < numberOrDate(value);
    case 'contains':
      return text.includes(value);
    case 'in':
      return value
        .split(',')
        .map((v) => v.trim())
        .includes(text);
    case 'between':
      return between(left, rawValue);
  }
}

/** Compare deux cellules ; les mois sont classés dans l'ordre du calendrier, pas de l'alphabet. */
export function compareCells(a: Cell, b: Cell): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const ma = MONTHS.indexOf(String(a));
  const mb = MONTHS.indexOf(String(b));
  if (ma >= 0 && mb >= 0) return ma - mb;
  return String(a ?? '').localeCompare(String(b ?? ''), 'fr');
}

// ---------- Relations ----------

function joinRows(rows: Row[], join: QueryJoin): Row[] {
  const fromLeft = rows.some((r) => join.leftFieldId in r);
  if (!fromLeft && !rows.some((r) => join.rightFieldId in r)) return rows;

  const currentField = fromLeft ? join.leftFieldId : join.rightFieldId;
  const otherField = fromLeft ? join.rightFieldId : join.leftFieldId;
  const others = DEMO_SOURCE_ROWS[fromLeft ? join.rightSourceId : join.leftSourceId] ?? [];
  const keepCurrent = join.type === 'full' || join.type === (fromLeft ? 'left' : 'right');
  const keepOther = join.type === 'full' || join.type === (fromLeft ? 'right' : 'left');

  const used = new Set<Row>();
  const out: Row[] = [];
  for (const current of rows) {
    const found = others.filter(
      (o) => String(o[otherField] ?? '') === String(current[currentField] ?? ''),
    );
    for (const other of found) {
      used.add(other);
      out.push({ ...current, ...other });
    }
    if (!found.length && keepCurrent) out.push(current);
  }
  if (keepOther) out.push(...others.filter((o) => !used.has(o)));
  return out;
}

function joinedRows(query: DataQuery): Row[] {
  const [first, ...rest] = query.sourceIds;
  if (!first) return [];
  let rows: Row[] = (DEMO_SOURCE_ROWS[first] ?? []).map((r) => ({ ...r }));
  const joined = new Set([first]);

  // Une relation peut dépendre d'une autre : on boucle tant qu'il y en a une d'applicable.
  let pending = query.joins.filter(
    (j) => query.sourceIds.includes(j.leftSourceId) && query.sourceIds.includes(j.rightSourceId),
  );
  for (let progress = true; progress; ) {
    progress = false;
    for (const join of pending) {
      if (joined.has(join.leftSourceId) === joined.has(join.rightSourceId)) continue;
      rows = joinRows(rows, join);
      joined.add(join.leftSourceId).add(join.rightSourceId);
      progress = true;
    }
    pending = pending.filter((j) => !(joined.has(j.leftSourceId) && joined.has(j.rightSourceId)));
  }

  // Source sans relation : toutes les combinaisons (comme dans le prototype)
  for (const id of rest.filter((s) => !joined.has(s))) {
    rows = rows.flatMap((row) => (DEMO_SOURCE_ROWS[id] ?? []).map((o) => ({ ...row, ...o })));
  }
  return rows;
}

// ---------- Transformations ----------

/** Calcule « a + b * (c - d) » sans eval(). Un champ absent vaut 0 ; renvoie null si invalide. */
export function evaluateFormula(formula: string, row: Row): number | null {
  const tokens = formula.match(/[A-Za-z][\w-]*|\d+(?:\.\d+)?|[-+*/()]/g) ?? [];
  if (tokens.join('') !== formula.replace(/\s+/g, '')) return null;
  let i = 0;

  const factor = (): number => {
    const token = tokens[i++];
    if (token === '-') return -factor();
    if (token === '(') {
      const value = sum();
      return tokens[i++] === ')' ? value : NaN;
    }
    if (token === undefined || /^[+*/)]$/.test(token)) return NaN;
    return /^\d/.test(token) ? Number(token) : Number(row[token] ?? 0);
  };
  const product = (): number => {
    let value = factor();
    while (tokens[i] === '*' || tokens[i] === '/') {
      value = tokens[i++] === '*' ? value * factor() : value / factor();
    }
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (tokens[i] === '+' || tokens[i] === '-') {
      value = tokens[i++] === '+' ? value + product() : value - product();
    }
    return value;
  };

  const result = sum();
  return i === tokens.length && Number.isFinite(result) ? Math.round(result * 100) / 100 : null;
}

function formatCell(value: Cell, format: QueryTransformation['format']): Cell {
  if (value === null || value === undefined || value === '') return value;
  if (format === 'round') return Math.round(Number(value));
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return value;
  if (format === 'year') return String(date.getUTCFullYear());
  if (format === 'quarter') return `T${Math.floor(date.getUTCMonth() / 3) + 1}`;
  return MONTHS[date.getUTCMonth()];
}

function transform(rows: Row[], t: QueryTransformation): Row[] {
  const field = t.fieldId;
  switch (t.type) {
    case 'rename':
      return rows; // ne change que le libellé de la colonne (voir displayTable)
    case 'calculated':
      return t.outputLabel
        ? rows.map((r) => ({ ...r, [t.outputLabel!]: evaluateFormula(t.formula ?? '', r) }))
        : rows;
    case 'format':
      return field ? rows.map((r) => ({ ...r, [field]: formatCell(r[field], t.format) })) : rows;
    case 'uppercase':
      return field
        ? rows.map((r) => ({ ...r, [field]: String(r[field] ?? '').toUpperCase() }))
        : rows;
    case 'filterRows':
      return field && t.operator
        ? rows.filter((r) => matches(r[field], t.operator!, t.value ?? ''))
        : rows;
  }
}

// ---------- Exécution ----------

/** Identifie un critère paramétrable, même si deux requêtes ont des critères numérotés pareil. */
export function conditionKey(query: DataQuery, index: number): string {
  return `${query.id}/${index}/${query.conditions[index].fieldId}`;
}

/** Critères réellement appliqués : ceux que le lecteur a vidés disparaissent. */
function activeConditions(query: DataQuery, filters: RuntimeFilter[]) {
  return query.conditions.flatMap((c, i) => {
    if (!c.parametric) return [c];
    const chosen = filters.find((f) => f.conditionKey === conditionKey(query, i));
    const value = chosen ? chosen.value : c.value;
    return value.trim() ? [{ ...c, value }] : [];
  });
}

/** Lignes détaillées : relations, conditions, filtres d'affichage, transformations, tri. */
export function detailRows(query: DataQuery, filters: RuntimeFilter[]): Row[] {
  let rows = joinedRows(query);

  const conditions = activeConditions(query, filters);
  if (conditions.length) {
    rows = rows.filter((row) =>
      conditions.reduce((ok, c, i) => {
        const pass = matches(row[c.fieldId], c.operator, c.value);
        if (i === 0) return pass;
        return c.logical === 'AND' ? ok && pass : ok || pass;
      }, true),
    );
  }

  // Un filtre ne concerne que les requêtes qui contiennent le champ visé
  const known = new Set(queryFields(query).map((f) => f.id));
  for (const f of filters.filter((x) => !x.conditionKey && known.has(x.fieldId))) {
    rows = rows.filter((row) => matches(row[f.fieldId], f.operator, f.value));
  }

  for (const t of query.transformations) rows = transform(rows, t);

  const sort = query.sort;
  if (sort && sort.fieldId !== AGG_COLUMN) {
    const dir = sort.direction === 'desc' ? -1 : 1;
    rows.sort((a, b) => compareCells(a[sort.fieldId], b[sort.fieldId]) * dir);
  }
  return rows;
}

const limited = <T>(query: DataQuery, list: T[]): T[] =>
  list.slice(0, Math.max(1, query.rowLimit || 1000));

function aggregate(values: number[], fn: Aggregation): number {
  const sum = values.reduce((a, b) => a + b, 0);
  switch (fn) {
    case 'avg':
      return Math.round((sum / values.length) * 100) / 100;
    case 'min':
      return Math.min(...values);
    case 'max':
      return Math.max(...values);
    case 'count':
      return values.length;
    default:
      return sum;
  }
}

function groupRows(rows: Row[], fieldIds: string[]): Row[][] {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = JSON.stringify(fieldIds.map((id) => row[id] ?? null));
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()];
}

/** Colonnes du tableau détaillé : champs choisis (renommés au besoin) puis colonnes calculées. */
export function displayColumns(query: DataQuery): Column[] {
  const fields = queryFields(query);
  const renamed = new Map(
    query.transformations
      .filter((t) => t.type === 'rename' && t.fieldId && t.outputLabel)
      .map((t) => [t.fieldId!, t.outputLabel!]),
  );
  const cols: Column[] = query.selectedFieldIds.flatMap((id) => {
    const f = fields.find((x) => x.id === id);
    return f ? [{ id, label: renamed.get(id) ?? f.label, type: f.type }] : [];
  });
  for (const t of query.transformations) {
    if (t.type === 'calculated' && t.outputLabel) {
      cols.push({ id: t.outputLabel, label: t.outputLabel, type: 'number' });
    }
  }
  return cols;
}

/** Tableau détaillé : données brutes, export et widget « tableau de données ». */
export function displayTable(query: DataQuery, filters: RuntimeFilter[] = []): Table {
  return { cols: displayColumns(query), rows: limited(query, detailRows(query, filters)) };
}

/** Valeurs distinctes d'un champ, lues dans les données de sa source (100 au plus). */
export function fieldValues(fieldId: string): string[] {
  const source = DATA_SOURCES.find((s) => s.fields.some((f) => f.id === fieldId));
  const rows: Row[] = (source && DEMO_SOURCE_ROWS[source.id]) ?? [];
  return [...new Set(rows.map((r) => String(r[fieldId] ?? '')).filter(Boolean))].slice(0, 100);
}

/** Résultat final de la requête, agrégation comprise (aperçu de l'assistant). */
export function resultTable(query: DataQuery): Table {
  const field = query.aggregationFieldId;
  const detail = displayTable({ ...query, rowLimit: Number.MAX_SAFE_INTEGER });
  if (query.aggregation === 'none' || !field) {
    return { cols: detail.cols, rows: limited(query, detail.rows) };
  }

  const source = queryFields(query).find((f) => f.id === field);
  const rows: Row[] = groupRows(detail.rows, query.groupByFieldIds).map((group) => ({
    ...Object.fromEntries(query.groupByFieldIds.map((id) => [id, group[0][id]])),
    [AGG_COLUMN]: aggregate(
      group.map((r) => Number(r[field]) || 0),
      query.aggregation,
    ),
  }));
  if (query.sort?.fieldId === AGG_COLUMN) {
    const dir = query.sort.direction === 'desc' ? -1 : 1;
    rows.sort((a, b) => compareCells(a[AGG_COLUMN], b[AGG_COLUMN]) * dir);
  }
  return {
    cols: [
      ...detail.cols.filter((c) => query.groupByFieldIds.includes(c.id)),
      {
        id: AGG_COLUMN,
        label: t('{0} de {1}', t(AGG_LABEL[query.aggregation]), source?.label ?? field),
        type: query.aggregation === 'count' ? 'number' : (source?.type ?? 'number'),
      },
    ],
    rows: limited(query, rows),
  };
}

/** Champs utilisés par les graphiques : catégorie(s) et mesure. */
function chartFields(query: DataQuery): { categories: string[]; measure?: DataField } {
  const fields = queryFields(query);
  const selected = query.selectedFieldIds.flatMap((id) => fields.find((f) => f.id === id) ?? []);
  const categories = [
    ...new Set([
      ...query.groupByFieldIds,
      ...selected.filter((f) => !isNumeric(f.type)).map((f) => f.id),
    ]),
  ];
  const measure =
    fields.find((f) => f.id === query.aggregationFieldId) ??
    selected.find((f) => isNumeric(f.type));
  return { categories, measure };
}

/** Vrai si la mesure est un montant : sert à afficher « TND ». */
export function isAmountQuery(query: DataQuery): boolean {
  return query.aggregation !== 'count' && chartFields(query).measure?.type === 'amount';
}

function measureOf(rows: Row[], query: DataQuery, measure?: { id: string }): number {
  if (!measure) return rows.length; // aucun champ numérique : on compte les lignes
  return aggregate(
    rows.map((r) => Number(r[measure.id]) || 0),
    query.aggregation,
  );
}

/** Colonne ajoutée aux lignes quand on regroupe par jour, semaine, mois… */
const TIME = '__periode';

/** Date utilisable comme axe du temps : choisie dans la requête et non transformée. */
export function timeField(query: DataQuery): DataField | undefined {
  const changed = query.transformations.filter((t) => t.type === 'format').map((t) => t.fieldId);
  return queryFields(query).find(
    (f) => f.type === 'date' && query.selectedFieldIds.includes(f.id) && !changed.includes(f.id),
  );
}

export function periodLabel(value: Cell, unit: TimeUnit): string | null {
  const date = new Date(String(value ?? ''));
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = (d: Date) =>
    `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
  switch (unit) {
    case 'day':
      return day(date);
    case 'week': {
      // Semaine désignée par son lundi
      const monday = new Date(date);
      monday.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      return day(monday);
    }
    case 'month':
      return `${MONTHS[month]} ${year}`;
    case 'quarter':
      return `T${Math.floor(month / 3) + 1} ${year}`;
    case 'year':
      return String(year);
  }
}

/** Lignes et champs d'un graphique ; avec une période, les lignes sont rangées dans l'ordre du temps. */
function chartRows(
  query: DataQuery,
  filters: RuntimeFilter[],
  options: ChartOptions,
): { rows: Row[]; categories: string[]; measure?: DataField } {
  const { categories, measure } = chartFields(query);
  const rows = detailRows(query, filters);
  const unit = options.timeUnit;
  const time = unit && timeField(query);
  if (!unit || !time) return { rows, categories, measure };
  return {
    rows: rows
      .flatMap((r) => {
        const label = periodLabel(r[time.id], unit);
        return label ? [{ ...r, [TIME]: label }] : [];
      })
      .sort((a: Row, b: Row) => String(a[time.id]).localeCompare(String(b[time.id]))),
    categories: [TIME, ...categories.filter((id) => id !== time.id)],
    measure,
  };
}

/** Champs numériques d'une requête, colonnes calculées comprises : une série chacun. */
export function measureFields(query: DataQuery): Column[] {
  return displayColumns(query).filter((c) => isNumeric(c.type));
}

/** Points « libellé / valeur » pour KPI, barres, courbes, secteurs et jauge. */
export function chartPoints(
  query: DataQuery,
  filters: RuntimeFilter[] = [],
  options: ChartOptions = {},
): ChartPoint[] {
  const { rows, categories, measure } = chartRows(query, filters, options);
  const label = categories[0];
  const points = groupRows(rows, label ? [label] : []).map((group) => ({
    label: label ? String(group[0][label] ?? 'Sans libellé') : 'Total',
    value: measureOf(group, query, measure),
  }));
  if (query.sort?.fieldId === AGG_COLUMN) {
    const dir = query.sort.direction === 'desc' ? -1 : 1;
    points.sort((a, b) => (a.value - b.value) * dir);
  }
  return limited(query, points);
}

/** Croisement de deux catégories, pour les barres empilées et la carte de chaleur. */
export function chartMatrix(
  query: DataQuery,
  filters: RuntimeFilter[] = [],
  options: ChartOptions = {},
): Matrix {
  const { rows, categories, measure } = chartRows(query, filters, options);
  const [x, y] = categories;
  const distinct = (id?: string) =>
    id ? [...new Set(rows.map((r) => String(r[id] ?? 'Sans libellé')))] : ['Total'];
  const labels = limited(query, distinct(x));

  if (options.series === 'measures') {
    const measures = measureFields(query);
    const groups = labels.map((l) => rows.filter((r) => !x || String(r[x] ?? 'Sans libellé') === l));
    return {
      labels,
      series: measures.map((m) => m.label),
      values: groups.map((g) => measures.map((m) => measureOf(g, query, m))),
    };
  }

  const series = distinct(y);
  const values = labels.map((l) =>
    series.map((s) => {
      const cell = rows.filter(
        (r) =>
          (!x || String(r[x] ?? 'Sans libellé') === l) &&
          (!y || String(r[y] ?? 'Sans libellé') === s),
      );
      return cell.length ? measureOf(cell, query, measure) : 0;
    }),
  );
  return { labels, series, values };
}

// ---------- Mise en forme ----------

const NUMBER = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export function formatValue(value: Cell, type: FieldType = 'text'): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'number') {
    const text = NUMBER.format(value);
    return type === 'amount' ? `${text} TND` : type === 'percent' ? `${text} %` : text;
  }
  if (type === 'date' && dateValue(value) !== null) {
    return new Date(value).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  return value;
}
