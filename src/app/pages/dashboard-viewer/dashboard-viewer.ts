import { ChangeDetectorRef, Component, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule, Share2 } from 'lucide-angular';
import {
  ACCESS_LABELS, DashboardDataService, DashboardWidget, Density, FilterDef, FilterValue, REFRESH_OPTIONS,
} from '../../services/dashboard-data';
import { filterText, isActive, toRuntimeFilters, widgetFilters } from '../../services/dashboard-filters';
import { displayTable, formatValue, queryFields, sourceSummary, Table } from '../../services/query-engine';
import { buildXlsx } from '../../services/xlsx';
import { QueryStore } from '../../services/query-store';
import { RuntimeFilter } from '../../models/query';
import { ShareModal } from '../../components/share-modal/share-modal';
import { WidgetContent } from '../../components/widget-content/widget-content';
import { DataGrid } from '../../components/data-grid/data-grid';

@Component({
  selector: 'app-dashboard-viewer',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ShareModal, WidgetContent, DataGrid],
  templateUrl: './dashboard-viewer.html',
  styleUrl: './dashboard-viewer.css',
})
export class DashboardViewer implements OnInit, OnDestroy {
  private queries = inject(QueryStore);
  // Angular 21 fonctionne sans zone.js : après un setTimeout/setInterval, il faut
  // signaler soi-même que l'affichage a changé (sinon le compte à rebours reste figé).
  private cdr = inject(ChangeDetectorRef);

  notFound = false;
  color = '#2563eb';
  columns = 12;
  density: Density = 'compact';
  /** Filtres traduits pour le moteur de requêtes (recalculés à chaque changement) */
  runtimeFilters: RuntimeFilter[] = [];
  maxWidget: DashboardWidget | null = null;
  dashboardId: string | null = null;
  dashboardName: string = '';
  status: string = '';
  widgets: DashboardWidget[] = [];
  filters: FilterDef[] = [];
  readonly ShareIcon = Share2;
  // Rafraîchissement automatique
  readonly intervalOptions = REFRESH_OPTIONS;
  refreshInterval: number = 60;
  autoRefreshEnabled: boolean = true;
  secondsRemaining: number = 60;
  lastRefresh: Date = new Date();
  isRefreshing: boolean = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  // Kiosque
  kioskMode: boolean = false;

  // Fenêtre "Voir les données"
  dataWidget: DashboardWidget | null = null;
  rawData: Table = { cols: [], rows: [] };
  dataFilters: string[] = [];

  // Partage
  showShareModal: boolean = false;
  toast: string = '';
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private dataService: DashboardDataService
  ) {}

  ngOnInit() {
    // On s'abonne (au lieu de lire une seule fois) : un widget peut ouvrir un autre tableau de bord
    this.route.paramMap.subscribe((params) => this.open(params.get('id') ?? ''));
    this.timer = setInterval(() => this.tick(), 1000);
  }

  private open(id: string) {
    const config = this.dataService.getDashboard(id);
    this.dashboardId = id;
    this.notFound = !config;
    this.closeData();
    this.maxWidget = null;
    if (!config) return;
    this.dashboardName = config.name;
    this.status = config.status === 'Brouillon' ? config.status : '';
    this.color = this.dataService.summaries.find((s) => s.id === id)?.color ?? this.color;
    this.columns = config.columns;
    this.density = config.density;
    this.widgets = config.widgets;
    this.onIntervalChange(config.refreshSeconds);
    this.filters = this.restoreFilters(config.filters);
    this.runtimeFilters = toRuntimeFilters(this.filters);
  }

  ngOnDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  // ---------- Rafraîchissement ----------

  private tick() {
    // Pause automatique : onglet caché, rafraîchissement désactivé ou mis en pause
    if (this.refreshInterval === 0 || !this.autoRefreshEnabled || document.hidden) return;
    this.secondsRemaining--;
    this.cdr.markForCheck();
    if (this.secondsRemaining <= 0) {
      this.refreshData();
      this.secondsRemaining = this.refreshInterval;
    }
  }

  get remainingLabel(): string {
    const s = this.secondsRemaining;
    if (s < 60) return s + 's';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  }

  onIntervalChange(seconds: number) {
    this.refreshInterval = seconds;
    this.secondsRemaining = seconds;
    if (seconds > 0) this.autoRefreshEnabled = true;
  }

  toggleAutoRefresh() {
    if (this.refreshInterval === 0) return;
    this.autoRefreshEnabled = !this.autoRefreshEnabled;
    if (this.autoRefreshEnabled) this.secondsRemaining = this.refreshInterval;
  }

  refreshData() {
    // TODO: recharger les vraies données depuis le backend (aujourd'hui : données de démonstration)
    this.isRefreshing = true;
    this.lastRefresh = new Date();
    setTimeout(() => {
      this.isRefreshing = false;
      this.cdr.markForCheck();
    }, 700);
  }

  manualRefresh() {
    this.secondsRemaining = this.refreshInterval;
    this.refreshData();
  }

  // ---------- Kiosque ----------

  toggleKiosk() {
    this.kioskMode = !this.kioskMode;
    if (this.kioskMode) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // Quitter le plein écran avec Échap quitte aussi le mode kiosque
  @HostListener('document:fullscreenchange')
  onFullscreenChange() {
    if (this.kioskMode && !document.fullscreenElement) {
      this.kioskMode = false;
    }
  }

  // ---------- Navigation ----------

  goBack() {
    this.router.navigate(['/']);
  }

  onEdit() {
    this.router.navigate(['/dashboard', this.dashboardId, 'edit']);
  }

  trackById(_: number, item: { id: string }) {
    return item.id;
  }

  onWidgetClick(w: DashboardWidget) {
    if (w.navigateTo) this.router.navigate(['/dashboard', w.navigateTo]);
  }

  // ---------- Filtres ----------

  setFilter(f: FilterDef, value: FilterValue) {
    this.applyFilters(this.filters.map((x) => (x === f ? { ...x, value } : x)));
  }

  setDate(f: FilterDef, index: 0 | 1, value: string) {
    const range = this.dateRange(f);
    range[index] = value;
    this.setFilter(f, range.join(','));
  }

  dateRange(f: FilterDef): string[] {
    const [start = '', end = ''] = String(f.value).split(',');
    return [start, end];
  }

  resetFilters() {
    const config = this.dashboardId && this.dataService.getDashboard(this.dashboardId);
    if (config) this.applyFilters(config.filters.map((f) => ({ ...f })));
  }

  private applyFilters(filters: FilterDef[]) {
    this.filters = filters;
    this.runtimeFilters = toRuntimeFilters(filters);
    try {
      const values = Object.fromEntries(filters.map((f) => [f.id, f.value]));
      localStorage.setItem(this.filterKey, JSON.stringify(values));
    } catch {
      /* stockage indisponible : les filtres ne seront simplement pas mémorisés */
    }
  }

  private get filterKey(): string {
    return 'cockpitng.filters.' + this.dashboardId;
  }

  /** Reprend les choix de la dernière visite, s'ils existent encore parmi les options. */
  private restoreFilters(filters: FilterDef[]): FilterDef[] {
    let saved: Record<string, FilterValue> = {};
    try {
      saved = JSON.parse(localStorage.getItem(this.filterKey) ?? '{}') ?? {};
    } catch {
      /* valeurs illisibles : on garde celles par défaut */
    }
    return filters.map((f) => {
      const value = saved[f.id];
      const isList = f.type === 'multiselect';
      if (value === undefined || Array.isArray(value) !== isList) return { ...f };
      const usesOptions = isList || f.type === 'select';
      const valid = !usesOptions || [value].flat().every((v) => f.options.includes(v));
      return valid ? { ...f, value } : { ...f };
    });
  }

  // ---------- Partage ----------

  onShare() {
    this.showShareModal = true;
  }

  closeShareModal() {
    this.showShareModal = false;
  }

  onShareSave(event: { level: string; people: unknown[] }) {
    const label = ACCESS_LABELS[event.level] ?? event.level;
    if (this.dashboardId) {
      this.dataService.updateAccess(this.dashboardId, label);
    }
    this.showToast('Partage enregistré : ' + label);
  }

  private showToast(message: string) {
    this.toast = message;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = '';
      this.cdr.markForCheck();
    }, 3000);
  }

  // ---------- Données brutes et export ----------

  private getRawData(w: DashboardWidget): Table {
    const query = this.queries.find(w.queryId);
    return query ? displayTable(query, widgetFilters(w, this.runtimeFilters)) : { cols: [], rows: [] };
  }

  canShowData(w: DashboardWidget): boolean {
    return w.kind !== 'text' && !!this.queries.find(w.queryId) && w.options?.allowRawData !== false;
  }

  canExport(w: DashboardWidget): boolean {
    return w.kind !== 'text' && !!this.queries.find(w.queryId) && w.options?.allowExport !== false;
  }

  sourceLabel(w: DashboardWidget): { name: string; detail: string } | null {
    const query = this.queries.find(w.queryId);
    return query ? { name: query.name, detail: sourceSummary(query) } : null;
  }

  openData(w: DashboardWidget) {
    const query = this.queries.find(w.queryId);
    const known = query ? queryFields(query) : [];
    const own = (w.filters ?? []).filter((f) => f.value.trim());
    this.rawData = this.getRawData(w);
    this.dataFilters = [
      ...this.filters
        .filter((f) => isActive(f) && known.some((k) => k.id === f.fieldId))
        .filter((f) => !own.some((o) => o.fieldId === f.fieldId))
        .map((f) => `${f.label} : ${filterText(f)}`),
      ...own.map((f) => `${known.find((k) => k.id === f.fieldId)?.label ?? f.fieldId} : ${f.value}`),
    ];
    this.dataWidget = w;
  }

  closeData() {
    this.dataWidget = null;
  }

  @HostListener('document:keydown.escape')
  closeWindows() {
    this.closeData();
    this.maxWidget = null;
  }

  exportCsv(w: DashboardWidget) {
    const { cols, rows } = this.getRawData(w);
    if (!rows.length) {
      this.showToast('Aucune donnée à exporter avec les filtres actifs');
      return;
    }
    const esc = (v: string) => {
      // Une cellule commençant par = + - @ serait exécutée comme une formule par Excel
      const safe = /^[=+\-@]/.test(v) ? "'" + v : v;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const lines = [
      cols.map((c) => esc(c.label)),
      ...rows.map((r) =>
        cols.map((c) => {
          const v = r[c.id];
          // Nombres bruts (virgule décimale) pour rester calculables dans Excel
          return typeof v === 'number' ? String(v).replace('.', ',') : esc(v ? formatValue(v, c.type) : '');
        }),
      ),
    ].map((r) => r.join(';'));
    // BOM + séparateur ";" : s'ouvre correctement dans Excel en français
    this.download(w, 'csv', ['\uFEFF' + lines.join('\r\n')], 'text/csv;charset=utf-8;');
  }

  exportExcel(w: DashboardWidget) {
    const table = this.getRawData(w);
    if (!table.rows.length) {
      this.showToast('Aucune donnée à exporter avec les filtres actifs');
      return;
    }
    const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    this.download(w, 'xlsx', [buildXlsx(w.title, table)], type);
  }

  private download(w: DashboardWidget, extension: string, content: BlobPart[], type: string) {
    const blob = new Blob(content, { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const date = new Date().toLocaleDateString('sv-SE'); // AAAA-MM-JJ
    a.download = `${this.slug(w.title)}_${this.slug(this.dashboardName)}_${date}.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
    this.showToast('Export terminé : ' + a.download);
  }

  private slug(text: string): string {
    return (
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'donnees'
    );
  }
}
