import { Component, computed, inject, input } from '@angular/core';
import { RuntimeFilter } from '../../models/query';
import { DashboardWidget } from '../../services/dashboard-data';
import { widgetFilters } from '../../services/dashboard-filters';
import {
  chartMatrix,
  chartPoints,
  compareCells,
  displayTable,
  formatValue,
  isAmountQuery,
} from '../../services/query-engine';
import { QueryStore } from '../../services/query-store';
import { DataGrid } from '../data-grid/data-grid';

export const CHART_COLORS = ['#2563eb', '#16a34a', '#d97706', '#7c3aed', '#dc2626', '#0891b2'];

/** Arrondit une échelle à une valeur « ronde » : 243 000 → 250 000. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((s) => s * power).find((m) => m >= value)!;
}

/**
 * Contenu d'un widget, quel que soit son type.
 * Utilisé à l'identique par la visionneuse et par l'éditeur.
 * Pour qu'il se mette à jour, l'objet `widget` doit être REMPLACÉ, jamais modifié sur place.
 */
@Component({
  selector: 'app-widget-content',
  imports: [DataGrid],
  templateUrl: './widget-content.html',
  styleUrl: './widget-content.css',
})
export class WidgetContent {
  private store = inject(QueryStore);

  widget = input.required<DashboardWidget>();
  /** Filtres globaux du tableau de bord */
  filters = input<RuntimeFilter[]>([]);

  readonly colors = CHART_COLORS;
  readonly number = (v: number) => formatValue(v, 'number');

  kind = computed(() => this.widget().kind);
  options = computed(() => this.widget().options);
  query = computed(() => this.store.find(this.widget().queryId));
  private active = computed(() => widgetFilters(this.widget(), this.filters()));

  points = computed(() => {
    const q = this.query();
    return q ? chartPoints(q, this.active()) : [];
  });
  matrix = computed(() => {
    const q = this.query();
    return q ? chartMatrix(q, this.active()) : { labels: [], series: [], values: [] };
  });
  table = computed(() => {
    const q = this.query();
    return q ? displayTable(q, this.active()) : { cols: [], rows: [] };
  });

  empty = computed(() =>
    this.kind() === 'table' ? this.table().rows.length === 0 : this.points().length === 0,
  );

  color = computed(() => this.options()?.color || CHART_COLORS[0]);
  total = computed(() => this.points().reduce((s, p) => s + p.value, 0));
  ratio = computed(() => {
    const target = this.widget().target;
    return target ? (this.total() / target) * 100 : null;
  });

  format(v: number): string {
    const q = this.query();
    return formatValue(v, q && isAmountQuery(q) ? 'amount' : 'number');
  }

  // ---------- KPI ----------

  kpi = computed(() => {
    switch (this.widget().kpiFormat) {
      case 'percent': {
        const r = this.ratio();
        return r === null ? 'Objectif à définir' : formatValue(Math.round(r * 10) / 10, 'percent');
      }
      case 'integer':
        return this.number(this.table().rows.length);
      default:
        return this.format(this.total());
    }
  });

  /** Évolution entre les deux derniers mois ; null si la requête n'est pas mensuelle. */
  trend = computed(() => {
    const months = this.points().filter((p) => /^(Jan|Fév|Mar|Avr|Mai|Juin|Juil|Août|Sep|Oct|Nov|Déc)$/.test(p.label));
    if (months.length < 2 || months.length !== this.points().length) return null;
    const [previous, last] = [...months].sort((a, b) => compareCells(a.label, b.label)).slice(-2);
    if (!previous.value) return null;
    return {
      value: Math.round(((last.value - previous.value) / previous.value) * 1000) / 10,
      label: `${last.label} vs ${previous.label}`,
    };
  });

  // ---------- Barres et courbe ----------

  max = computed(() => niceMax(Math.max(0, ...this.points().map((p) => p.value))));
  ticks = computed(() => [1, 0.5, 0].map((r) => this.number(this.max() * r)));
  horizontal = computed(() => this.points().length > 8);

  /** Tracé dans un repère 100 × 100, étiré à la taille du widget. */
  line = computed(() => {
    const list = this.points();
    const dots = list.map((p, i) => ({
      ...p,
      x: list.length === 1 ? 50 : (i / (list.length - 1)) * 100,
      y: 100 - (Math.max(0, p.value) / this.max()) * 100,
    }));
    let path = '';
    dots.forEach((d, i) => {
      if (i === 0) path = `M${d.x},${d.y}`;
      else {
        const before = dots[i - 1];
        const mid = (before.x + d.x) / 2;
        path += ` C${mid},${before.y} ${mid},${d.y} ${d.x},${d.y}`;
      }
    });
    const area = dots.length > 1 ? `${path} L100,100 L0,100 Z` : '';
    return { dots, path, area };
  });

  // ---------- Barres empilées et carte de chaleur ----------

  stacks = computed(() => {
    const { labels, values } = this.matrix();
    const totals = values.map((r) => r.reduce((a, b) => a + b, 0));
    const max = niceMax(Math.max(0, ...totals));
    return {
      ticks: [1, 0.5, 0].map((r) => this.number(max * r)),
      bars: labels.map((label, i) => ({
        label,
        height: (totals[i] / max) * 100,
        parts: values[i].map((v) => ({ value: v, size: totals[i] ? (v / totals[i]) * 100 : 0 })),
      })),
    };
  });

  heatMax = computed(() => Math.max(1, ...this.matrix().values.flat()));

  // ---------- Secteurs ----------

  slices = computed(() =>
    this.points().map((p, i) => ({
      ...p,
      color: CHART_COLORS[i % CHART_COLORS.length],
      percent: this.total() ? Math.round((p.value / this.total()) * 100) : 0,
    })),
  );

  gradient = computed(() => {
    const total = this.total();
    if (total <= 0) return '#eceef1';
    let done = 0;
    const stops = this.slices().map((s) => {
      const start = (done / total) * 360;
      done += s.value;
      return `${s.color} ${start}deg ${(done / total) * 360}deg`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  });

  // ---------- Jauge ----------

  gauge = computed(() => {
    const r = this.ratio();
    if (r === null) return null;
    const percent = Math.round(r);
    return {
      percent,
      // longueur de l'arc : 100 = demi-cercle complet
      arc: Math.min(100, Math.max(0, r)),
      color: r >= 80 ? '#16a34a' : r >= 50 ? '#d97706' : '#dc2626',
    };
  });
}
