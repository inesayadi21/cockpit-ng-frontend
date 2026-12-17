import { ChangeDetectorRef, Component, ElementRef, HostListener, inject, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import {
  DashboardConfig,
  DashboardDataService,
  DashboardWidget,
  WidgetKind,
  WidgetOptions,
} from '../../services/dashboard-data';
import { findFreePlace, resolveCollisions } from '../../services/dashboard-layout';
import { queryFields, sourceSummary } from '../../services/query-engine';
import { QueryStore } from '../../services/query-store';
import { DataField, FilterOperator, RuntimeFilter } from '../../models/query';
import { CHART_COLORS, WidgetContent } from '../../components/widget-content/widget-content';
import { DashboardSettingsModal } from '../../components/dashboard-settings-modal/dashboard-settings-modal';

interface WidgetType {
  kind: WidgetKind;
  width: number;
  height: number;
  icon: string;
  name: string;
  desc: string;
}

type DragMode = 'move' | 'resize' | 'resize-x' | 'resize-y' | null;

@Component({
  selector: 'app-dashboard-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, WidgetContent, DashboardSettingsModal],
  templateUrl: './dashboard-editor.html',
  styleUrl: './dashboard-editor.css',
})
export class DashboardEditor {
  @ViewChild('canvasGrid') canvasGridRef!: ElementRef<HTMLDivElement>;

  readonly store = inject(QueryStore);
  private cdr = inject(ChangeDetectorRef);

  /** Copie de travail : la version enregistrée ne change qu'au clic sur « Enregistrer ». */
  config: DashboardConfig | null = null;
  color = '#2563eb';
  showSettings = false;
  justSaved = false;
  dirty = false;

  readonly ROW_HEIGHT = 40;
  readonly colors = CHART_COLORS;
  readonly sourceSummary = sourceSummary;
  readonly filterOperators: { value: FilterOperator; label: string }[] = [
    { value: 'eq', label: 'égal à' },
    { value: 'neq', label: 'différent de' },
    { value: 'contains', label: 'contient' },
    { value: 'gt', label: 'supérieur à' },
    { value: 'lt', label: 'inférieur à' },
  ];

  widgetTypes: WidgetType[] = [
    { kind: 'kpi', width: 3, height: 3, icon: 'gauge', name: 'Indicateur (KPI)', desc: 'Valeur unique avec tendance.' },
    { kind: 'bar', width: 5, height: 6, icon: 'bar-chart-3', name: 'Graphique en barres', desc: 'Comparaison entre catégories.' },
    { kind: 'stacked', width: 5, height: 6, icon: 'layers', name: 'Barres empilées', desc: "Composition d'un total." },
    { kind: 'line', width: 6, height: 5, icon: 'line-chart', name: 'Graphique en courbes', desc: 'Évolution dans le temps.' },
    { kind: 'pie', width: 4, height: 5, icon: 'pie-chart', name: 'Graphique circulaire', desc: 'Répartition proportionnelle.' },
    { kind: 'donut', width: 4, height: 5, icon: 'circle', name: 'Graphique en anneau', desc: 'Répartition + valeur centrale.' },
    { kind: 'heatmap', width: 6, height: 6, icon: 'flame', name: 'Carte de chaleur', desc: 'Intensité sur une grille.' },
    { kind: 'gauge', width: 3, height: 4, icon: 'target', name: 'Jauge', desc: "Atteinte d'un objectif." },
    { kind: 'table', width: 7, height: 6, icon: 'table', name: 'Tableau de données', desc: 'Données tabulaires détaillées.' },
    { kind: 'text', width: 4, height: 3, icon: 'file-text', name: 'Texte / Remarque', desc: 'Contenu textuel libre.' },
  ];

  searchQuery: string = '';

  selectedId: string | null = null;

  get selectedWidget(): DashboardWidget | null {
    return this.config?.widgets.find((w) => w.id === this.selectedId) ?? null;
  }

  get gap(): number {
    return { compact: 8, normal: 12, airy: 18 }[this.config?.density ?? 'compact'];
  }

  activeConfigTab: string = 'donnees';
  configTabs = [
    { id: 'donnees', label: 'Données' },
    { id: 'affichage', label: 'Affichage' },
    { id: 'filtres', label: 'Filtres' },
    { id: 'interactions', label: 'Interactions' },
  ];

  // --- Drag & resize state ---
  private dragMode: DragMode = null;
  private dragWidget: DashboardWidget | null = null;
  /** Positions au début du geste : les voisins reprennent leur place si on s'éloigne. */
  private dragOrigin: DashboardWidget[] = [];
  private dragStartX = 0;
  private dragStartY = 0;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private dataService: DashboardDataService
  ) {}

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    const stored = this.dataService.getDashboard(id);
    if (!stored) return;
    this.config = structuredClone(stored);
    this.color = this.dataService.summaries.find((s) => s.id === id)?.color ?? this.color;
  }

  // ---------- Barre du haut ----------

  goBack() {
    if (this.dirty && !confirm('Quitter sans enregistrer vos modifications ?')) return;
    this.router.navigate(['/']);
  }

  /** Le navigateur demande confirmation si on ferme l'onglet avec du travail non enregistré. */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent) {
    if (this.dirty) event.preventDefault();
  }

  onSave(status?: string) {
    if (!this.config) return;
    this.config = {
      ...this.config,
      name: this.config.name.trim() || 'Tableau de bord sans nom',
      status: status ?? this.config.status,
    };
    this.dataService.saveDashboard(this.config);
    this.dirty = false;
    this.justSaved = true;
    setTimeout(() => {
      this.justSaved = false;
      this.cdr.markForCheck();
    }, 1500);
  }

  onPublish() {
    this.onSave('Publié');
  }

  onPreview() {
    if (!this.config) return;
    this.onSave();
    this.router.navigate(['/dashboard', this.config.id]);
  }

  onSettingsSaved(config: DashboardConfig) {
    this.showSettings = false;
    this.patchConfig({ ...config, widgets: resolveCollisions(config.widgets, config.columns) });
  }

  patchConfig(patch: Partial<DashboardConfig>) {
    if (!this.config) return;
    this.config = { ...this.config, ...patch };
    this.dirty = true;
  }

  // ---------- Widgets ----------

  get filteredWidgetTypes(): WidgetType[] {
    if (!this.searchQuery.trim()) return this.widgetTypes;
    const q = this.searchQuery.toLowerCase();
    return this.widgetTypes.filter((w) => w.name.toLowerCase().includes(q));
  }

  addWidgetFromCatalog(wt: WidgetType) {
    if (!this.config) return;
    const { widgets, columns } = this.config;
    const widget = findFreePlace<DashboardWidget>(
      {
        id: 'w-' + crypto.randomUUID(),
        kind: wt.kind,
        title: wt.name,
        col: 1,
        row: 1,
        width: wt.width,
        height: wt.height,
        ...(wt.kind === 'kpi' && { kpiFormat: 'amount' as const }),
      },
      widgets,
      columns,
    );
    this.patchConfig({ widgets: [...widgets, widget] });
    this.selectedId = widget.id;
  }

  // trackBy donne une identité stable aux éléments des listes : sans lui, Angular recrée le HTML
  // à chaque affichage (perte du focus, voire boucle infinie avec les <option>).
  trackByIndex(index: number) {
    return index;
  }

  trackById(_: number, w: { id: string }) {
    return w.id;
  }

  deleteWidget(w: DashboardWidget) {
    if (!this.config || !confirm(`Supprimer le widget « ${w.title} » ?`)) return;
    this.patchConfig({ widgets: this.config.widgets.filter((x) => x.id !== w.id) });
    this.selectedId = null;
  }

  /** Remplace le widget sélectionné par une copie modifiée (c'est ce qui déclenche le redessin). */
  patch(change: Partial<DashboardWidget>) {
    if (!this.config) return;
    this.patchConfig({
      widgets: this.config.widgets.map((w) => (w.id === this.selectedId ? { ...w, ...change } : w)),
    });
  }

  patchOptions(change: WidgetOptions) {
    this.patch({ options: { ...this.selectedWidget?.options, ...change } });
  }

  patchLayout(key: 'col' | 'row' | 'width' | 'height', value: number | null) {
    // Champ vidé pendant la saisie : on attend un vrai nombre
    if (!this.config || !this.selectedId || value === null) return;
    const widgets = this.config.widgets.map((w) =>
      w.id === this.selectedId ? { ...w, [key]: value } : w,
    );
    this.patchConfig({ widgets: resolveCollisions(widgets, this.config.columns, this.selectedId) });
  }

  // ---------- Filtres propres au widget ----------

  fieldsOf(w: DashboardWidget): DataField[] {
    const query = this.store.find(w.queryId);
    return query ? queryFields(query) : [];
  }

  addFilter(w: DashboardWidget) {
    const first = this.fieldsOf(w)[0];
    if (first) this.patch({ filters: [...(w.filters ?? []), { fieldId: first.id, operator: 'eq', value: '' }] });
  }

  setFilter(w: DashboardWidget, index: number, change: Partial<RuntimeFilter>) {
    this.patch({ filters: w.filters?.map((f, i) => (i === index ? { ...f, ...change } : f)) });
  }

  removeFilter(w: DashboardWidget, index: number) {
    this.patch({ filters: w.filters?.filter((_, i) => i !== index) });
  }

  get otherDashboards() {
    return this.dataService.summaries.filter((d) => d.id !== this.config?.id && !d.archived);
  }

  // ---------- Déplacement et redimensionnement ----------

  startDrag(event: MouseEvent, w: DashboardWidget) {
    this.startGesture(event, w, 'move');
  }

  startResize(
    event: MouseEvent,
    w: DashboardWidget,
    mode: 'resize' | 'resize-x' | 'resize-y' = 'resize'
  ) {
    this.startGesture(event, w, mode);
  }

  private startGesture(event: MouseEvent, w: DashboardWidget, mode: DragMode) {
    event.preventDefault();
    event.stopPropagation();
    this.selectedId = w.id;
    this.dragMode = mode;
    this.dragWidget = w;
    this.dragOrigin = this.config?.widgets ?? [];
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
  }

  @HostListener('window:mousemove', ['$event'])
  onMouseMove(event: MouseEvent) {
    const start = this.dragWidget;
    if (!this.dragMode || !start || !this.config || !this.canvasGridRef) return;

    const columns = this.config.columns;
    const rect = this.canvasGridRef.nativeElement.getBoundingClientRect();
    const deltaCol = Math.round((event.clientX - this.dragStartX) / (rect.width / columns));
    const deltaRow = Math.round((event.clientY - this.dragStartY) / (this.ROW_HEIGHT + this.gap));

    const next = { ...start };
    if (this.dragMode === 'move') {
      next.col = start.col + deltaCol;
      next.row = start.row + deltaRow;
    }
    // La largeur ne peut pas dépasser le bord droit de la grille
    if (this.dragMode === 'resize' || this.dragMode === 'resize-x') {
      next.width = Math.max(1, Math.min(start.width + deltaCol, columns - start.col + 1));
    }
    if (this.dragMode === 'resize' || this.dragMode === 'resize-y') {
      next.height = Math.max(2, start.height + deltaRow);
    }

    const current = this.config.widgets.find((w) => w.id === next.id);
    if (
      current?.col === next.col && current.row === next.row &&
      current.width === next.width && current.height === next.height
    ) return;

    const widgets = this.dragOrigin.map((w) => (w.id === next.id ? next : w));
    this.patchConfig({ widgets: resolveCollisions(widgets, columns, next.id) });
  }

  @HostListener('window:mouseup')
  onMouseUp() {
    this.dragMode = null;
    this.dragWidget = null;
  }
}
