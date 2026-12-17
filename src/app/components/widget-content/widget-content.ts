import { t, TranslatePipe } from '../../services/i18n';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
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
  Row,
} from '../../services/query-engine';
import { QueryStore } from '../../services/query-store';
import { onTheme } from '../../services/theme';
import { parseRichText } from '../../services/rich-text';
import { LucideAngularModule } from 'lucide-angular';
import { DataGrid } from '../data-grid/data-grid';

export const CHART_COLORS = ['#2563eb', '#16a34a', '#d97706', '#7c3aed', '#dc2626', '#0891b2'];

/** Les mêmes, lisibles dans les deux thèmes */
const SERIES_COLORS = CHART_COLORS.map((c) => onTheme(c));

/** Arrondit une échelle à une valeur « ronde » : 243 000 → 250 000. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((s) => s * power).find((m) => m >= value)!;
}

/** Couleur d'une valeur selon ses seuils ; vert < orange = « plus c'est petit, mieux c'est ». */
export function levelColor(value: number, goodAt?: number, warnAt?: number): string | undefined {
  if (goodAt === undefined && warnAt === undefined) return undefined;
  const good = goodAt ?? Infinity;
  const warn = warnAt ?? goodAt!;
  const smaller = goodAt !== undefined && warnAt !== undefined && goodAt < warnAt;
  const reaches = (limit: number) => (smaller ? value <= limit : value >= limit);
  return reaches(good) ? '#15803d' : reaches(warn) ? '#b45309' : '#dc2626';
}

/**
 * Contenu d'un widget, quel que soit son type.
 * Utilisé à l'identique par la visionneuse et par l'éditeur.
 * Pour qu'il se mette à jour, l'objet `widget` doit être REMPLACÉ, jamais modifié sur place.
 */
@Component({
  selector: 'app-widget-content',
  imports: [TranslatePipe, NgTemplateOutlet, DataGrid, LucideAngularModule],
  templateUrl: './widget-content.html',
  styleUrl: './widget-content.css',
  host: { '[class.with-multi]': 'multi()' },
})
export class WidgetContent {
  private store = inject(QueryStore);

  widget = input.required<DashboardWidget>();
  /** Filtres globaux du tableau de bord */
  filters = input<RuntimeFilter[]>([]);

  /** Un clic sur une ligne de tableau est utile (consultation) ou non (éditeur) */
  clickableRows = input(false);
  /** Nom sous lequel mémoriser la disposition des colonnes d'un tableau */
  gridKey = input('');
  rowClick = output<Row>();
  rowAction = output<{ row: Row; action: 'detail' | 'open' }>();

  readonly onTheme = onTheme;
  readonly colors = SERIES_COLORS;
  /** Catégories masquées en cliquant sur la légende (le temps de la visite) */
  hidden = signal<string[]>([]);

  toggleCategory(label: string): void {
    this.hidden.update((h) => (h.includes(label) ? h.filter((x) => x !== label) : [...h, label]));
  }

  /** Clic sur un secteur : il reste seul ; un deuxième clic les rétablit tous. */
  isolateSlice(event: MouseEvent, pie: HTMLElement): void {
    if (!this.clickableRows()) return; // dans l'éditeur, le clic sélectionne le widget
    event.stopPropagation();
    const box = pie.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    const radius = Math.hypot(x, y) / box.width;
    if (radius > 0.5 || (this.kind() === 'donut' && radius < 0.23)) return;
    // L'angle part du haut et tourne comme une montre, comme le dégradé qui dessine les secteurs
    const ratio = ((Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1) * this.shownTotal();
    let sum = 0;
    const shown = this.slices().filter((s) => !s.hidden);
    const slice = shown.find((s) => (sum += s.value) >= ratio);
    if (!slice) return;
    this.hidden.set(shown.length === 1 ? [] : this.points().map((p) => p.label).filter((l) => l !== slice.label));
  }

  /** Forme courte pour les petits espaces : 1 533 000 → « 1,5 M » */
  readonly short = (v: number) =>
    new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  readonly number = (v: number) => formatValue(v, 'number');

  kind = computed(() => this.widget().kind);
  options = computed(() => this.widget().options);
  query = computed(() => this.store.find(this.widget().queryId));
  private active = computed(() => widgetFilters(this.widget(), this.filters()));

  blocks = computed(() => parseRichText(this.widget().text ?? ''));

  /** La période et les séries ne concernent que les graphiques, pas un KPI ou un tableau. */
  private chartOptions = computed(() => {
    const { timeUnit, series } = this.options() ?? {};
    return ['bar', 'line', 'stacked'].includes(this.kind()) ? { timeUnit, series } : {};
  });
  /** Plusieurs courbes ou barres côte à côte */
  multi = computed(() => ['bar', 'line'].includes(this.kind()) && !!this.options()?.series);

  points = computed(() => {
    const q = this.query();
    return q ? chartPoints(q, this.active(), this.chartOptions()) : [];
  });
  matrix = computed(() => {
    const q = this.query();
    return q ? chartMatrix(q, this.active(), this.chartOptions()) : { labels: [], series: [], values: [] };
  });
  table = computed(() => {
    const q = this.query();
    return q ? displayTable(q, this.active()) : { cols: [], rows: [] };
  });

  empty = computed(() =>
    this.kind() === 'table' ? this.table().rows.length === 0 : this.points().length === 0,
  );

  color = computed(() => onTheme(this.options()?.color || CHART_COLORS[0]));
  total = computed(() => this.points().reduce((s, p) => s + p.value, 0));
  ratio = computed(() => {
    const target = this.widget().target;
    const min = this.kind() === 'gauge' ? (this.options()?.min ?? 0) : 0;
    return target && target !== min ? ((this.total() - min) / (target - min)) * 100 : null;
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
        return r === null ? t('Objectif à définir') : formatValue(Math.round(r * 10) / 10, 'percent');
      }
      case 'integer':
        return this.number(this.table().rows.length);
      default:
        return this.format(this.total());
    }
  });

  private kpiNumber = computed(() => (this.widget().kpiFormat === 'integer' ? this.table().rows.length : this.total()));

  kpiColor = computed(() => {
    const o = this.options();
    const value = this.widget().kpiFormat === 'percent' ? this.ratio() : this.kpiNumber();
    return onTheme((value === null ? undefined : levelColor(value, o?.goodAt, o?.warnAt)) ?? o?.color);
  });

  /** Évolution entre les deux derniers mois (null si la requête n'est pas mensuelle) ou écart à l'objectif. */
  trend = computed(() => {
    if (this.options()?.trendRef === 'target') {
      const target = this.widget().target;
      return target
        ? { value: Math.round((this.kpiNumber() / target - 1) * 1000) / 10, label: t('vs objectif') }
        : null;
    }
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

  /** Séries visibles, chacune avec une valeur par libellé (une seule série en mode simple). */
  seriesList = computed(() => {
    if (!this.multi()) {
      return [{ name: '', color: this.color(), points: this.points() }];
    }
    const { labels, series, values } = this.matrix();
    return series
      .map((name, j) => ({
        name,
        color: SERIES_COLORS[j % SERIES_COLORS.length],
        points: labels.map((label, i) => ({ label, value: values[i][j] })),
      }))
      .filter((s) => !this.hidden().includes(s.name));
  });
  labels = computed(() => (this.multi() ? this.matrix().labels : this.points().map((p) => p.label)));
  max = computed(() =>
    niceMax(Math.max(0, ...this.seriesList().flatMap((s) => s.points.map((p) => p.value)))),
  );
  ticks = computed(() => [1, 0.5, 0].map((r) => this.number(this.max() * r)));
  horizontal = computed(() => {
    if (this.multi()) return false;
    const wanted = this.options()?.orientation;
    return wanted ? wanted === 'horizontal' : this.points().length > 8;
  });

  /** Tracé dans un repère 100 × 100, étiré à la taille du widget. */
  lines = computed(() => this.seriesList().map((s) => ({ ...s, ...this.trace(s.points) })));

  /** Trop de dates se chevauchent : on n'en affiche qu'une sur n, toujours avec la première. */
  shownLabels = computed(() => {
    const labels = this.labels();
    const step = Math.ceil(labels.length / 12);
    return labels.map((label, i) => ({
      label: i % step ? '' : label,
      x: labels.length === 1 ? 50 : (i / (labels.length - 1)) * 100,
    }));
  });

  /** Place laissée à chaque libellé, pour qu'ils ne se chevauchent pas. */
  labelWidth = computed(() => 100 / Math.max(1, this.shownLabels().filter((l) => l.label).length));

  private trace(list: { label: string; value: number }[]) {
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
  }

  // ---------- Barres empilées et carte de chaleur ----------

  stacks = computed(() => {
    const { labels, series, values: all } = this.matrix();
    const values = all.map((r) => r.map((v, j) => (this.hidden().includes(series[j]) ? 0 : v)));
    const percent = !!this.options()?.percent;
    const totals = values.map((r) => r.reduce((a, b) => a + b, 0));
    const max = niceMax(Math.max(0, ...totals));
    return {
      ticks: percent ? ['100 %', '50 %', '0 %'] : [1, 0.5, 0].map((r) => this.number(max * r)),
      bars: labels.map((label, i) => ({
        label,
        height: percent ? (totals[i] ? 100 : 0) : (totals[i] / max) * 100,
        parts: values[i].map((v) => ({ value: v, size: totals[i] ? (v / totals[i]) * 100 : 0 })),
      })),
    };
  });

  heatMax = computed(() => Math.max(1, ...this.matrix().values.flat()));
  heatColor(value: number): string {
    const ratio = value / this.heatMax();
    if (this.options()?.palette === 'coldhot') {
      return ratio < 0.5
        ? `color-mix(in srgb, #fef3c7 ${ratio * 200}%, #93c5fd)`
        : `color-mix(in srgb, #dc2626 ${(ratio - 0.5) * 200}%, #fef3c7)`;
    }
    return `color-mix(in srgb, ${this.color()} ${6 + ratio * 84}%, var(--c-surface))`;
  }

  // ---------- Secteurs ----------

  shownTotal = computed(() =>
    this.points().reduce((s, p) => (this.hidden().includes(p.label) ? s : s + p.value), 0),
  );

  slices = computed(() =>
    this.points().map((p, i) => {
      const hidden = this.hidden().includes(p.label);
      return {
        ...p,
        hidden,
        color: SERIES_COLORS[i % SERIES_COLORS.length],
        percent: hidden || !this.shownTotal() ? 0 : Math.round((p.value / this.shownTotal()) * 100),
      };
    }),
  );

  gradient = computed(() => {
    const total = this.shownTotal();
    if (total <= 0) return 'var(--c-hover)';
    let done = 0;
    const stops = this.slices().filter((s) => !s.hidden).map((s) => {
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
      color: onTheme(levelColor(r, this.options()?.goodAt ?? 80, this.options()?.warnAt ?? 50)),
    };
  });
}
