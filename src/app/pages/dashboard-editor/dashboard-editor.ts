import { direction, PluralPipe, t, TranslatePipe } from '../../services/i18n';
import { ChangeDetectorRef, Component, ElementRef, HostListener, inject, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { contextFields } from '../../services/dashboard-context';
import {
  CellRule,
  DashboardConfig,
  DashboardDataService,
  DashboardWidget,
  REFRESH_OPTIONS,
  WidgetKind,
  WidgetOptions,
} from '../../services/dashboard-data';
import { alignmentGuides, clampBox, findFreePlace, resolveCollisions } from '../../services/dashboard-layout';
import { Column, displayColumns, measureFields, queryFields, sourceSummary, timeField } from '../../services/query-engine';
import { KPI_ICONS } from '../../services/dashboard-data';
import { TEXT_COLORS } from '../../services/rich-text';
import { LIMITS } from '../../services/limits';
import { widgetBackground } from '../../services/theme';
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
  imports: [TranslatePipe, PluralPipe, CommonModule, FormsModule, LucideAngularModule, WidgetContent, DashboardSettingsModal],
  templateUrl: './dashboard-editor.html',
  styleUrls: ['./dashboard-editor.css', './dashboard-editor-gestures.css'],
})
export class DashboardEditor {
  readonly widgetBackground = widgetBackground;
  @ViewChild('canvasGrid') canvasGridRef!: ElementRef<HTMLDivElement>;

  readonly store = inject(QueryStore);
  private cdr = inject(ChangeDetectorRef);

  /** Copie de travail : la version enregistrée ne change qu'au clic sur « Enregistrer ». */
  config: DashboardConfig | null = null;
  color = '#2563eb';
  showSettings = false;
  justSaved = false;
  dirty = false;

  /** Travail retrouvé à l'ouverture, en attente du choix de l'utilisateur */
  recovered: { savedAt: Date; config: DashboardConfig } | null = null;
  /** Heure de la dernière sauvegarde automatique */
  draftSavedAt: Date | null = null;
  private draftTimer?: ReturnType<typeof setTimeout>;
  private readonly DRAFT_DELAY = 2000;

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
  private gestureSaved = false;
  /** Repères affichés pendant un déplacement */
  guides: { cols: number[]; rows: number[] } = { cols: [], rows: [] };
  private dragStartX = 0;
  private dragStartY = 0;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private dataService: DashboardDataService
  ) {}

  /** Partagé avec moi en lecture seule */
  readOnly = false;

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    const stored = this.dataService.getDashboard(id);
    this.readOnly = !!stored && !this.dataService.canEdit(id);
    if (!stored || this.readOnly) return;
    this.config = structuredClone(stored);
    this.color = this.dataService.summaries.find((s) => s.id === id)?.color ?? this.color;
    this.recovered = this.dataService.getDraft(id);
  }

  ngOnDestroy() {
    // Bouton « précédent » du navigateur : on n'a pas pu poser la question, on garde le travail
    this.flushDraft();
  }

  // ---------- Sauvegarde automatique ----------

  private scheduleDraft() {
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => {
      // Pas pendant un déplacement : on attend que le widget soit posé
      if (this.dragMode || this.catalogDrag) return this.scheduleDraft();
      this.flushDraft();
      this.cdr.markForCheck();
    }, this.DRAFT_DELAY);
  }

  private flushDraft() {
    clearTimeout(this.draftTimer);
    if (this.dirty && this.config) this.draftSavedAt = this.dataService.saveDraft(this.config);
  }

  private forgetDraft() {
    clearTimeout(this.draftTimer);
    this.dirty = false;
    this.draftSavedAt = null;
    this.recovered = null;
    if (this.config) this.dataService.clearDraft(this.config.id);
  }

  resumeDraft() {
    if (!this.recovered || !this.config) return;
    this.undoStack.push(this.config);
    this.config = this.recovered.config;
    this.draftSavedAt = this.recovered.savedAt;
    this.recovered = null;
    this.selectedId = null;
    this.dirty = true;
  }

  ignoreDraft() {
    this.recovered = null;
    if (this.config) this.dataService.clearDraft(this.config.id);
  }

  // ---------- Barre du haut ----------

  goBack() {
    if (this.dirty) {
      if (!confirm(t('Quitter sans enregistrer vos modifications ?'))) return;
      this.forgetDraft();
    }
    this.router.navigate(['/']);
  }

  /** Le navigateur demande confirmation si on ferme l'onglet avec du travail non enregistré. */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent) {
    this.flushDraft();
    if (this.dirty) event.preventDefault();
  }

  onSave(status?: string) {
    if (!this.config) return;
    this.config = {
      ...this.config,
      name: this.config.name.trim() || t('Tableau de bord sans nom'),
      status: status ?? this.config.status,
    };
    this.dataService.saveDashboard(this.config);
    this.forgetDraft();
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

  // ---------- Annuler et rétablir ----------

  private undoStack: DashboardConfig[] = [];
  private redoStack: DashboardConfig[] = [];
  private lastChange = 0;
  private readonly MAX_UNDO = 50;

  get canUndo() {
    return this.undoStack.length > 0;
  }

  get canRedo() {
    return this.redoStack.length > 0;
  }

  /** Retient l'état d'avant. Une frappe continue ou un glissement ne compte que pour une étape. */
  private remember() {
    const now = Date.now();
    const sameGesture = this.dragMode ? this.gestureSaved : now - this.lastChange < 600;
    this.lastChange = now;
    if (this.dragMode) this.gestureSaved = true;
    if (sameGesture && this.canUndo) return;
    this.undoStack = [...this.undoStack, this.config!].slice(-this.MAX_UNDO);
    this.redoStack = [];
  }

  undo() {
    this.travel(this.undoStack, this.redoStack);
  }

  redo() {
    this.travel(this.redoStack, this.undoStack);
  }

  private travel(from: DashboardConfig[], to: DashboardConfig[]) {
    const target = from.pop();
    if (!target || !this.config) return;
    to.push(this.config);
    // Le statut ne s'annule pas : « Publié » décrit ce qui est enregistré
    this.config = { ...target, status: this.config.status };
    this.lastChange = 0;
    this.dirty = true;
    this.recovered = null;
    this.scheduleDraft();
  }

  @HostListener('window:keydown', ['$event'])
  onShortcut(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || this.showSettings || this.dragMode) return;
    // Dans un champ de texte, Ctrl+Z annule la frappe : on laisse faire le navigateur
    if ((event.target as HTMLElement).closest?.('input, textarea, select')) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) this.redo();
    else this.undo();
  }

  patchConfig(patch: Partial<DashboardConfig>) {
    if (!this.config) return;
    this.remember();
    this.config = { ...this.config, ...patch };
    this.dirty = true;
    this.recovered = null; // l'utilisateur est reparti de la version enregistrée
    this.scheduleDraft();
  }

  // ---------- Widgets ----------

  get filteredWidgetTypes(): WidgetType[] {
    if (!this.searchQuery.trim()) return this.widgetTypes;
    const q = this.searchQuery.toLowerCase();
    return this.widgetTypes.filter((w) => w.name.toLowerCase().includes(q));
  }

  private newWidget(wt: WidgetType): DashboardWidget {
    return {
      id: 'w-' + crypto.randomUUID(),
      kind: wt.kind,
      title: t(wt.name),
      col: 1,
      row: 1,
      width: wt.width,
      height: wt.height,
      ...(wt.kind === 'kpi' && { kpiFormat: 'amount' as const }),
    };
  }

  private get isFull(): boolean {
    return (this.config?.widgets.length ?? 0) >= LIMITS.widgets;
  }

  /** Clic (ou touche Entrée) : le widget se place dans la première case libre. */
  addWidgetFromCatalog(wt: WidgetType) {
    if (!this.config || this.ignoreClick) return;
    if (this.isFull) {
      alert(t('Un tableau de bord contient au maximum {0} widgets.', LIMITS.widgets));
      return;
    }
    const { widgets, columns } = this.config;
    const widget = findFreePlace(this.newWidget(wt), widgets, columns);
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
    if (!this.config || !confirm(t('Supprimer le widget « {0} » ?', w.title))) return;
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

  // ---------- Tableau : règles de couleur et champ transmis ----------

  columnsOf(w: DashboardWidget): Column[] {
    const query = this.store.find(w.queryId);
    return query ? displayColumns(query) : [];
  }

  hasTimeField(w: DashboardWidget): boolean {
    const query = this.store.find(w.queryId);
    return !!query && !!timeField(query);
  }

  measuresOf(w: DashboardWidget): Column[] {
    const query = this.store.find(w.queryId);
    return query ? measureFields(query) : [];
  }

  readonly kpiIcons = KPI_ICONS;
  readonly refreshOptions = REFRESH_OPTIONS;
  readonly backgrounds = [
    { color: undefined, label: 'Blanc' },
    { color: '#f1f5f9', label: 'Gris' },
    { color: '#eff6ff', label: 'Bleu clair' },
    { color: '#f0fdf4', label: 'Vert clair' },
    { color: '#fffbeb', label: 'Jaune clair' },
    { color: '#fef2f2', label: 'Rouge clair' },
  ];
  readonly textColors = Object.keys(TEXT_COLORS);

  /** Entoure la sélection de marques (gras, italique, couleur) ou ajoute un début de ligne. */
  formatText(area: HTMLTextAreaElement, before: string, after = '', sample = 'texte') {
    const { selectionStart: start, selectionEnd: end, value } = area;
    const line = !after; // titre ou liste : la marque se place au début de la ligne
    const from = line ? value.lastIndexOf('\n', start - 1) + 1 : start;
    const selected = value.slice(from, end) || (line ? '' : t(sample));
    const text = value.slice(0, from) + before + selected + after + value.slice(end);
    this.patch({ text });
    setTimeout(() => {
      area.focus();
      area.setSelectionRange(from + before.length, from + before.length + selected.length);
    });
  }

  contextFieldsOf(w: DashboardWidget): DataField[] {
    const query = this.store.find(w.queryId);
    return query ? contextFields(query) : [];
  }

  addRule(w: DashboardWidget) {
    const columnId = this.columnsOf(w)[0]?.id;
    if (!columnId) return;
    this.patchOptions({ rules: [...(w.options?.rules ?? []), { columnId, operator: 'gt', value: '', level: 'bad' }] });
  }

  setRule(w: DashboardWidget, index: number, change: Partial<CellRule>) {
    this.patchOptions({ rules: w.options?.rules?.map((r, i) => (i === index ? { ...r, ...change } : r)) });
  }

  removeRule(w: DashboardWidget, index: number) {
    this.patchOptions({ rules: w.options?.rules?.filter((_, i) => i !== index) });
  }

  get otherDashboards() {
    return this.dataService.summaries.filter((d) => d.id !== this.config?.id && !d.archived);
  }

  // ---------- Glisser depuis le catalogue ----------

  /** Geste en cours ; `active` devient vrai quand la souris a vraiment bougé (sinon c'est un clic). */
  catalogDrag: {
    widget: DashboardWidget;
    startX: number;
    startY: number;
    x: number;
    y: number;
    active: boolean;
    inside: boolean;
    before: DashboardConfig;
  } | null = null;
  private ignoreClick = false;

  startCatalogDrag(event: PointerEvent, wt: WidgetType) {
    // Au doigt, ce geste fait défiler le catalogue : on ajoute alors le widget en le touchant
    if (event.button !== 0 || event.pointerType === 'touch' || !this.config || this.isFull) return;
    const { clientX: x, clientY: y } = event;
    this.catalogDrag = {
      widget: this.newWidget(wt), startX: x, startY: y, x, y,
      active: false, inside: false, before: this.config,
    };
  }

  private moveCatalogDrag(event: PointerEvent) {
    const drag = this.catalogDrag!;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.active ||= Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > 5;
    if (!drag.active) return;

    const grid = this.canvasGridRef.nativeElement;
    const area = grid.parentElement!.getBoundingClientRect();
    const inside =
      drag.x > area.left && drag.x < area.right && drag.y > area.top && drag.y < area.bottom;
    if (!inside) {
      if (drag.inside) this.config = drag.before;
      drag.inside = false;
      return;
    }

    const { columns, widgets } = drag.before;
    const rect = grid.getBoundingClientRect();
    const next = clampBox(
      {
        ...drag.widget,
        // La première colonne est à droite en arabe
        col: Math.floor((direction > 0 ? drag.x - rect.left : rect.right - drag.x) / (rect.width / columns)) + 1,
        row: Math.max(1, Math.floor((drag.y - rect.top) / (this.ROW_HEIGHT + this.gap)) + 1),
      },
      columns,
    );
    if (drag.inside && next.col === drag.widget.col && next.row === drag.widget.row) return;
    drag.inside = true;
    drag.widget = next;
    this.config = { ...drag.before, widgets: resolveCollisions([...widgets, next], columns, next.id) };
  }

  private endCatalogDrag() {
    const drag = this.catalogDrag!;
    this.catalogDrag = null;
    if (!drag.active) return; // simple clic : addWidgetFromCatalog s'en charge
    // Le navigateur peut envoyer un « clic » juste après le relâchement
    this.ignoreClick = true;
    setTimeout(() => (this.ignoreClick = false));
    if (!drag.inside || !this.config) return;
    const { widgets } = this.config;
    this.config = drag.before; // pour que « Annuler » revienne à la grille d'avant le dépôt
    this.lastChange = 0;
    this.patchConfig({ widgets });
    this.selectedId = drag.widget.id;
  }

  @HostListener('window:keydown.escape')
  cancelCatalogDrag() {
    if (!this.catalogDrag) return;
    this.config = this.catalogDrag.before;
    this.catalogDrag = null;
  }

  // ---------- Déplacement et redimensionnement ----------

  startDrag(event: PointerEvent, w: DashboardWidget) {
    this.startGesture(event, w, 'move');
  }

  startResize(
    event: PointerEvent,
    w: DashboardWidget,
    mode: 'resize' | 'resize-x' | 'resize-y' = 'resize'
  ) {
    this.startGesture(event, w, mode);
  }

  private startGesture(event: PointerEvent, w: DashboardWidget, mode: DragMode) {
    event.preventDefault();
    event.stopPropagation();
    this.selectedId = w.id;
    this.dragMode = mode;
    this.dragWidget = w;
    this.gestureSaved = false;
    this.dragOrigin = this.config?.widgets ?? [];
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
  }

  @HostListener('window:pointermove', ['$event'])
  onMouseMove(event: PointerEvent) {
    if (this.catalogDrag) return this.moveCatalogDrag(event);
    const start = this.dragWidget;
    if (!this.dragMode || !start || !this.config || !this.canvasGridRef) return;

    const columns = this.config.columns;
    const rect = this.canvasGridRef.nativeElement.getBoundingClientRect();
    const deltaCol = Math.round((direction * (event.clientX - this.dragStartX)) / (rect.width / columns));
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

    this.placeWidget(next, this.dragOrigin);
    const moved = this.config.widgets.find((w) => w.id === next.id)!;
    this.guides = alignmentGuides(moved, this.config.widgets.filter((w) => w.id !== next.id));
  }

  private placeWidget(next: DashboardWidget, widgets: DashboardWidget[]) {
    const { columns } = this.config!;
    const moved = widgets.map((w) => (w.id === next.id ? next : w));
    this.patchConfig({ widgets: resolveCollisions(moved, columns, next.id) });
  }

  /** Au clavier : les flèches déplacent le widget, Maj + flèches change sa taille, Suppr le retire. */
  onWidgetKey(event: KeyboardEvent, w: DashboardWidget) {
    if (event.target !== event.currentTarget || !this.config) return;
    if (event.key === 'Enter' || event.key === ' ') this.selectedId = w.id;
    else if (event.key === 'Delete' || event.key === 'Backspace') this.deleteWidget(w);
    else {
      const x = { ArrowRight: direction, ArrowLeft: -direction }[event.key] ?? 0;
      const y = { ArrowDown: 1, ArrowUp: -1 }[event.key] ?? 0;
      if (!x && !y) return;
      const { columns, widgets } = this.config;
      const next = event.shiftKey
        ? {
            ...w,
            width: Math.max(1, Math.min(w.width + x, columns - w.col + 1)),
            height: Math.max(2, w.height + y),
          }
        : { ...w, col: w.col + x, row: Math.max(1, w.row + y) };
      this.selectedId = w.id;
      this.placeWidget(next, widgets);
    }
    event.preventDefault();
  }

  // ---------- Versions ----------

  restoreVersion(config: DashboardConfig) {
    if (!this.config) return;
    this.showSettings = false;
    this.selectedId = null;
    this.lastChange = 0;
    this.patchConfig({ ...structuredClone(config), id: this.config.id, status: this.config.status });
  }

  @HostListener('window:pointerup')
  @HostListener('window:pointercancel')
  onMouseUp() {
    if (this.catalogDrag) this.endCatalogDrag();
    this.dragMode = null;
    this.dragWidget = null;
    this.guides = { cols: [], rows: [] };
  }
}
