import { plural, t, TranslatePipe } from '../../services/i18n';
import { ChangeDetectorRef, Component, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule, Share2 } from 'lucide-angular';
import {
  ACCESS_LABELS, DashboardDataService, DashboardWidget, Density, FilterDef, FilterValue, REFRESH_OPTIONS, SharedPerson,
} from '../../services/dashboard-data';
import {
  filterText, isActive, ReaderFilter, readerFilters, toRuntimeFilters, widgetFilters, withReaderValues,
} from '../../services/dashboard-filters';
import {
  contextField, contextFilters, DashboardContext, makeContext, NavigationState, readNavigationState, TrailStep,
} from '../../services/dashboard-context';
import { Column, displayTable, formatValue, queryFields, Row, sourceSummary, Table } from '../../services/query-engine';
import { buildXlsx } from '../../services/xlsx';
import { audit } from '../../services/audit-log';
import { widgetBackground } from '../../services/theme';
import { QueryStore } from '../../services/query-store';
import { FilterOperator, RuntimeFilter } from '../../models/query';
import { ShareModal } from '../../components/share-modal/share-modal';
import { WidgetContent } from '../../components/widget-content/widget-content';
import { DataGrid } from '../../components/data-grid/data-grid';

@Component({
  selector: 'app-dashboard-viewer',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule, LucideAngularModule, ShareModal, WidgetContent, DataGrid],
  templateUrl: './dashboard-viewer.html',
  styleUrl: './dashboard-viewer.css',
})
export class DashboardViewer implements OnInit, OnDestroy {
  readonly widgetBackground = widgetBackground;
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
  /** Filtres que les requêtes et les widgets laissent au lecteur, et ses choix */
  readerFilters: ReaderFilter[] = [];
  private readerValues: Record<string, string> = {};
  private savedWidgets: DashboardWidget[] = [];
  readonly ShareIcon = Share2;
  readonly formatValue = formatValue;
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

  // Navigation entre tableaux de bord
  trail: TrailStep[] = [];
  context?: DashboardContext;
  /** Titres des widgets que le contexte ne peut pas filtrer (leur requête n'a pas ce champ) */
  outOfContext: string[] = [];

  // Détail d'une ligne de tableau
  detail: { title: string; cols: Column[]; row: Row } | null = null;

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
    this.cdr.markForCheck(); // bouton « précédent » : aucun clic dans la page ne prévient Angular
    this.dashboardId = id;
    this.notFound = !config;
    this.closeWindows();
    ({ trail: this.trail, context: this.context } = readNavigationState(history.state));
    if (!config) return;
    this.dataService.countView(id);
    this.dashboardName = config.name;
    this.status = config.status === 'Brouillon' ? config.status : '';
    this.color = this.dataService.summaries.find((s) => s.id === id)?.color ?? this.color;
    this.columns = config.columns;
    this.density = config.density;
    this.savedWidgets = config.widgets;
    this.widgets = config.widgets;
    this.readerFilters = readerFilters(config.widgets, (q) => this.queries.find(q));
    this.readerValues = this.restoreReaderValues();
    this.ownRefresh = config.widgets.flatMap((w) => {
      const every = w.options?.refreshSeconds;
      return every ? [{ id: w.id, every, remaining: every }] : [];
    });
    this.refreshedAt = Object.fromEntries(this.ownRefresh.map((r) => [r.id, new Date()]));
    this.onIntervalChange(config.refreshSeconds);
    this.filters = this.restoreFilters(config.filters);
    this.updateRuntimeFilters();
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
    if (!this.hasAutoRefresh || !this.autoRefreshEnabled || document.hidden) return;
    this.cdr.markForCheck();
    const due = this.ownRefresh.filter((r) => --r.remaining <= 0);
    due.forEach((r) => (r.remaining = r.every));
    if (due.length) this.redraw((w) => due.some((r) => r.id === w.id));
    if (this.refreshInterval === 0) return;
    this.secondsRemaining--;
    if (this.secondsRemaining <= 0) {
      this.refreshData((w) => w.options?.refreshSeconds === undefined);
      this.secondsRemaining = this.refreshInterval;
    }
  }

  /** Widgets qui ont leur propre rythme (cahier §8.2) ; ils ne suivent plus celui du tableau de bord. */
  private ownRefresh: { id: string; every: number; remaining: number }[] = [];
  /** Heure du dernier rafraîchissement de ces widgets */
  refreshedAt: Record<string, Date> = {};

  get hasAutoRefresh(): boolean {
    return this.refreshInterval > 0 || this.ownRefresh.length > 0;
  }

  /** Remplacer un widget par sa copie suffit à relancer sa requête. */
  private redraw(concerned: (w: DashboardWidget) => boolean) {
    this.widgets = this.widgets.map((w) => (concerned(w) ? { ...w } : w));
    for (const w of this.widgets) {
      if (w.options?.refreshSeconds !== undefined && concerned(w)) this.refreshedAt[w.id] = new Date();
    }
  }

  get remainingLabel(): string {
    // Le prochain rafraîchissement, quel que soit le widget concerné
    const s = Math.min(
      ...(this.refreshInterval ? [this.secondsRemaining] : []),
      ...this.ownRefresh.map((r) => r.remaining),
    );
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
    if (!this.hasAutoRefresh) return;
    this.autoRefreshEnabled = !this.autoRefreshEnabled;
    if (this.autoRefreshEnabled) this.secondsRemaining = this.refreshInterval;
  }

  refreshData(concerned: (w: DashboardWidget) => boolean = () => true) {
    this.redraw(concerned);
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
    if (this.trail.length) this.goToStep(this.trail.length - 1);
    else this.router.navigate(['/']);
  }

  /** Revient à une étape du fil d'Ariane, avec le contexte qu'elle avait. */
  goToStep(index: number) {
    const step = this.trail[index];
    this.openDashboard(step.id, { trail: this.trail.slice(0, index), context: step.context });
  }

  private openDashboard(id: string, state: NavigationState) {
    // `state` reste dans l'historique du navigateur : rien n'apparaît dans l'adresse (noms de clients…)
    this.router.navigate(['/dashboard', id], { state });
  }

  private follow(id: string, context?: DashboardContext) {
    const here = { id: this.dashboardId!, name: this.dashboardName, context: this.context };
    this.openDashboard(id, { trail: [...this.trail, here], context });
  }

  clearContext() {
    this.context = undefined;
    this.updateRuntimeFilters();
    history.replaceState({ ...history.state, context: undefined }, '');
  }

  get canEdit(): boolean {
    return this.dataService.canEdit(this.dashboardId ?? '');
  }

  get isOwner(): boolean {
    return this.dataService.isOwner(this.dashboardId ?? '');
  }

  onEdit() {
    this.router.navigate(['/dashboard', this.dashboardId, 'edit']);
  }

  trackById(_: number, item: { id: string }) {
    return item.id;
  }

  trackByKey(_: number, f: { key: string }) {
    return f.key;
  }

  /** Ajouté au libellé quand « égal à » ne va pas de soi. */
  readonly operatorLabels: Partial<Record<FilterOperator, string>> = {
    neq: '≠', gt: '>', lt: '<', contains: 'contient', in: 'parmi',
  };

  trackByIndex(index: number) {
    return index;
  }

  onWidgetClick(w: DashboardWidget) {
    if (w.navigateTo) this.follow(w.navigateTo);
  }

  /** Clic sur une ligne : ouvre le tableau de bord lié avec ce contexte, sinon le détail. */
  onRowClick(w: DashboardWidget, row: Row) {
    const query = this.queries.find(w.queryId);
    if (!query) return;
    if (w.navigateTo) {
      const field = contextField(query, w.contextFieldId);
      this.follow(w.navigateTo, makeContext(field, field && row[field.id]));
      return;
    }
    this.showDetail(w, row);
  }

  private showDetail(w: DashboardWidget, row: Row) {
    const query = this.queries.find(w.queryId);
    if (!query) return;
    this.maxWidget = null;
    this.detail = { title: w.title, cols: displayTable(query).cols, row };
  }

  onRowAction(w: DashboardWidget, { row, action }: { row: Row; action: 'detail' | 'open' }) {
    if (action === 'detail') this.showDetail(w, row);
    else this.onRowClick(w, row);
  }

  closeDetail() {
    this.detail = null;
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
    if (!config) return;
    this.readerValues = {};
    this.applyFilters(config.filters.map((f) => ({ ...f })));
  }

  readerValue(f: ReaderFilter): string {
    return this.readerValues[f.key] ?? f.defaultValue;
  }

  setReaderValue(f: ReaderFilter, value: string) {
    this.readerValues = { ...this.readerValues, [f.key]: value };
    this.applyFilters(this.filters);
  }

  private restoreReaderValues(): Record<string, string> {
    try {
      const saved = JSON.parse(localStorage.getItem(this.filterKey) ?? '{}')?.['__lecteur'] ?? {};
      return Object.fromEntries(
        this.readerFilters
          .filter((f) => typeof saved[f.key] === 'string')
          .map((f) => [f.key, saved[f.key]]),
      );
    } catch {
      return {};
    }
  }

  private applyFilters(filters: FilterDef[]) {
    this.filters = filters;
    this.updateRuntimeFilters();
    try {
      const values = { ...Object.fromEntries(filters.map((f) => [f.id, f.value])), __lecteur: this.readerValues };
      localStorage.setItem(this.filterKey, JSON.stringify(values));
    } catch {
      /* stockage indisponible : les filtres ne seront simplement pas mémorisés */
    }
  }

  /** Filtres réservés aux éditeurs : appliqués, mais pas proposés au lecteur. */
  get visibleFilters(): FilterDef[] {
    return this.filters.filter((f) => !f.hidden);
  }

  /** Le contexte (ligne cliquée) l'emporte sur un filtre global qui vise le même champ. */
  private updateRuntimeFilters() {
    const context = contextFilters(this.context);
    const ids = context.map((f) => f.fieldId);
    this.widgets = this.savedWidgets.map((w) => withReaderValues(w, this.readerValues));
    const conditions = Object.entries(this.readerValues).map(
      ([conditionKey, value]): RuntimeFilter => ({ fieldId: '', operator: 'eq', value, conditionKey }),
    );
    this.runtimeFilters = [
      ...conditions,
      ...toRuntimeFilters(this.filters).filter((f) => !ids.includes(f.fieldId)),
      ...context,
    ];
    this.outOfContext = !context.length ? [] : this.widgets
      .filter((w) => {
        const query = this.queries.find(w.queryId);
        return query && !queryFields(query).some((f) => ids.includes(f.id));
      })
      .map((w) => w.title);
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
      if (f.hidden) return { ...f };
      if (value === undefined || Array.isArray(value) !== isList) return { ...f };
      const usesOptions = isList || f.type === 'select' || f.type === 'period';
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

  get meta() {
    return this.dataService.summaries.find((s) => s.id === this.dashboardId);
  }

  onShareSave(event: { level: string; people: SharedPerson[] }) {
    const label = ACCESS_LABELS[event.level] ?? event.level;
    if (this.dashboardId) {
      this.dataService.updateAccess(this.dashboardId, label, event.people);
    }
    this.showToast(t('Partage enregistré :') + ' ' + t(label));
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
    const contextIds = contextFilters(this.context).map((f) => f.fieldId);
    const context = known.some((k) => contextIds.includes(k.id)) ? this.context : undefined;
    this.dataFilters = [
      ...(context ? [`${context.label} : ${context.value}`] : []),
      ...this.filters
        .filter((f) => isActive(f) && known.some((k) => k.id === f.fieldId))
        .filter((f) => !f.excludedWidgets?.includes(w.id) && !own.some((o) => o.fieldId === f.fieldId))
        .filter((f) => !contextIds.includes(f.fieldId!))
        .map((f) => `${f.label} : ${filterText(f)}`),
      ...this.readerFilters
        .filter((f) => query && f.key.startsWith(query.id + '/') && this.readerValue(f).trim())
        .map((f) => `${f.label} : ${this.readerValue(f)}`),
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
    this.closeDetail();
    this.maxWidget = null;
  }

  exportCsv(w: DashboardWidget) {
    const { cols, rows } = this.getRawData(w);
    if (!rows.length) {
      this.showToast(t('Aucune donnée à exporter avec les filtres actifs'));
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
    this.download(w, rows.length, 'csv', ['\uFEFF' + lines.join('\r\n')], 'text/csv;charset=utf-8;');
  }

  exportExcel(w: DashboardWidget) {
    const table = this.getRawData(w);
    if (!table.rows.length) {
      this.showToast(t('Aucune donnée à exporter avec les filtres actifs'));
      return;
    }
    const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    this.download(w, table.rows.length, 'xlsx', [buildXlsx(w.title, table)], type);
  }

  private download(w: DashboardWidget, count: number, extension: string, content: BlobPart[], type: string) {
    const blob = new Blob(content, { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const date = new Date().toLocaleDateString('sv-SE'); // AAAA-MM-JJ
    a.download = `${this.slug(w.title)}_${this.slug(this.dashboardName)}_${date}.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
    audit('Export de données', [this.dashboardName, w.title, plural(count, 'enregistrement')].join(' · '));
    this.showToast(t('Export terminé :') + ' ' + a.download);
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
