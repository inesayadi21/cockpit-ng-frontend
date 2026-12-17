import { inject, Injectable } from '@angular/core';
import { DataQuery } from '../models/query';
import {
  DashboardConfig, DashboardDataService, DashboardMeta, DashboardWidget, FilterDef, KPI_ICONS, REFRESH_OPTIONS, WidgetKind,
} from './dashboard-data';
import { LIMITS } from './limits';
import { resolveCollisions } from './dashboard-layout';
import { DATA_SOURCES } from './demo-data';
import { QueryStore } from './query-store';

/** Contenu du fichier exporté : le tableau de bord ET ses requêtes, sinon ses widgets seraient vides ailleurs. */
export interface DashboardFile {
  format: 'cockpitng-dashboard';
  version: 1;
  meta: Pick<DashboardMeta, 'description' | 'tags' | 'color'>;
  dashboard: DashboardConfig;
  queries: DataQuery[];
}

const KINDS: WidgetKind[] = ['kpi', 'bar', 'stacked', 'line', 'pie', 'donut', 'heatmap', 'gauge', 'table', 'text'];
const FILTER_TYPES = ['select', 'multiselect', 'period', 'date', 'daterange', 'range', 'text'];

type Data = Record<string, unknown>;
const isObject = (v: unknown): v is Data => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string';
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText);
const isList = (v: unknown, check: (x: Data) => boolean): boolean =>
  Array.isArray(v) && v.every((x) => isObject(x) && check(x));
const isFlag = (v: unknown) => typeof v === 'boolean';
const optional = (v: unknown, check: (x: unknown) => boolean) => v === undefined || check(v);

const isRuntimeFilter = (f: Data) => isText(f['fieldId']) && isText(f['operator']) && isText(f['value']) &&
  optional(f['parametric'], isFlag);

/** Seules des couleurs « #rrggbb » : une image distante dans un fond pourrait servir à pister le lecteur. */
const isColor = (v: unknown) => isText(v) && /^#[0-9a-f]{6}$/i.test(v);
const oneOf = (...list: string[]) => (v: unknown) => isText(v) && list.includes(v);

/** Options dont une valeur imprévue casserait l'affichage. */
const OPTION_CHECKS: Record<string, (v: unknown) => boolean> = {
  color: isColor,
  background: isColor,
  icon: oneOf(...KPI_ICONS.map((i) => i.id)),
  subtitle: isText,
  centerText: isText,
  min: (v) => typeof v === 'number',
  series: oneOf('category', 'measures'),
  timeUnit: oneOf('day', 'week', 'month', 'quarter', 'year'),
  palette: oneOf('single', 'coldhot'),
  textSize: oneOf('small', 'normal', 'large'),
  textAlign: oneOf('start', 'center', 'end'),
  frame: oneOf('card', 'border', 'none'),
  subtotalBy: isText,
  trendRef: oneOf('previous', 'target'),
  gaugeShape: oneOf('arc', 'linear'),
  legendPosition: oneOf('bottom', 'top'),
  // Seuls les rythmes proposés : 0,001 seconde bloquerait la page
  refreshSeconds: (v) => REFRESH_OPTIONS.some((o) => o.seconds === v),
};

const isWidget = (w: Data) =>
  isText(w['id']) && isText(w['title']) && KINDS.includes(w['kind'] as WidgetKind) &&
  ['col', 'row', 'width', 'height'].every((k) => Number.isInteger(w[k]) && (w[k] as number) >= 1 && (w[k] as number) <= 500) &&
  optional(w['filters'], (f) => isList(f, isRuntimeFilter)) &&
  optional(w['text'], isText) &&
  optional(w['options'], (o) => isObject(o) &&
    Object.entries(OPTION_CHECKS).every(([key, check]) => optional(o[key], check)) && optional(o['rules'], (r) =>
    isList(r, (x) => isText(x['columnId']) && isText(x['operator']) && isText(x['value']))));

const isFilter = (f: Data) =>
  isText(f['id']) && isText(f['label']) && FILTER_TYPES.includes(f['type'] as string) &&
  isTextList(f['options']) && (f['type'] === 'multiselect' ? isTextList(f['value']) : isText(f['value'])) &&
  optional(f['valueMap'], isObject) && optional(f['excludedWidgets'], isTextList);

const isQuery = (q: Data) =>
  isText(q['id']) && isText(q['name']) && isText(q['description']) && isText(q['updatedAt']) &&
  isText(q['aggregation']) && typeof q['rowLimit'] === 'number' &&
  isTextList(q['sourceIds']) && q['sourceIds'].every((id) => DATA_SOURCES.some((s) => s.id === id)) &&
  isTextList(q['selectedFieldIds']) && isTextList(q['groupByFieldIds']) &&
  isList(q['joins'], (j) => ['leftSourceId', 'leftFieldId', 'rightSourceId', 'rightFieldId', 'type'].every((k) => isText(j[k]))) &&
  isList(q['conditions'], isRuntimeFilter) &&
  isList(q['transformations'], (t) => isText(t['type']));

/** Vérifie un fichier venu de l'extérieur. Renvoie null au moindre doute : on n'importe rien à moitié. */
export function parseDashboardFile(text: string): DashboardFile | null {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(file) || file['format'] !== 'cockpitng-dashboard' || file['version'] !== 1) return null;
  const { dashboard: d, meta, queries } = file;
  const valid =
    isObject(d) && isText(d['name']) && Number.isInteger(d['columns']) && (d['columns'] as number) >= 1 && (d['columns'] as number) <= 12 &&
    ['compact', 'normal', 'airy'].includes(d['density'] as string) &&
    Number.isInteger(d['refreshSeconds']) && (d['refreshSeconds'] as number) >= 0 &&
    isList(d['widgets'], isWidget) && (d['widgets'] as unknown[]).length <= LIMITS.widgets && isList(d['filters'], isFilter) &&
    isObject(meta) && isText(meta['description']) && isTextList(meta['tags']) &&
    isText(meta['color']) && /^#[0-9a-f]{6}$/i.test(meta['color']) &&
    isList(queries, isQuery);
  return valid ? (file as unknown as DashboardFile) : null;
}

/** Export et import de la configuration complète d'un tableau de bord (cahier §4.3). */
@Injectable({ providedIn: 'root' })
export class DashboardTransfer {
  private data = inject(DashboardDataService);
  private queries = inject(QueryStore);

  export(id: string): DashboardFile | null {
    const dashboard = this.data.getDashboard(id);
    const meta = this.data.summaries.find((s) => s.id === id);
    if (!dashboard || !meta) return null;
    const used = new Set(dashboard.widgets.map((w) => w.queryId));
    return {
      format: 'cockpitng-dashboard',
      version: 1,
      meta: { description: meta.description, tags: meta.tags, color: meta.color },
      dashboard,
      queries: this.queries.queries().filter((q) => used.has(q.id)),
    };
  }

  /** Renvoie l'identifiant du nouveau tableau de bord, ou null si le fichier n'est pas valable. */
  import(text: string): string | null {
    const file = parseDashboardFile(text);
    if (!file) return null;
    const { dashboard, meta } = file;
    // Une requête locale de même identifiant mais différente n'est jamais écrasée : on en crée une autre
    const ids = new Map(file.queries.map((q) => [q.id, this.queries.adopt(q)]));
    const widgets: DashboardWidget[] = dashboard.widgets.map((w) => ({
      ...w,
      queryId: w.queryId && ids.get(w.queryId),
      navigateTo: w.navigateTo && this.data.getDashboard(w.navigateTo) ? w.navigateTo : undefined,
    }));
    const filters: FilterDef[] = dashboard.filters;
    return this.data.createDashboard({
      name: dashboard.name,
      description: meta.description,
      color: meta.color,
      tags: meta.tags,
      content: {
        columns: dashboard.columns,
        density: dashboard.density,
        refreshSeconds: dashboard.refreshSeconds,
        filters,
        widgets: resolveCollisions(widgets, dashboard.columns),
      },
    }).id;
  }
}
