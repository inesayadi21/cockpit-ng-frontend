import { PluralPipe, TranslatePipe } from '../../services/i18n';
import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { CellRule } from '../../services/dashboard-data';
import { Column, compareCells, formatValue, matches, Row, Table } from '../../services/query-engine';

/** Disposition choisie par l'utilisateur : ordre et largeur des colonnes. */
interface ColumnLayout {
  order: string[];
  widths: Record<string, number>;
}

/** Tableau avec recherche, tri, pagination, colonnes déplaçables et redimensionnables. */
@Component({
  selector: 'app-data-grid',
  host: {
    '(window:pointermove)': 'onPointerMove($event)',
    '(window:pointerup)': 'endResize()',
    '(window:pointercancel)': 'endResize()',
  },
  imports: [TranslatePipe, PluralPipe],
  templateUrl: './data-grid.html',
  styleUrl: './data-grid.css',
})
export class DataGrid {
  table = input.required<Table>();
  showTotals = input(false);
  rules = input<CellRule[]>([]);
  /** Vrai si un clic sur une ligne déclenche quelque chose */
  clickable = input(false);
  rowClick = output<Row>();
  /** Colonne qui regroupe les lignes ; vide = pas de sous-totaux */
  subtotalBy = input('');
  detailButton = input(false);
  openButton = input(false);
  rowAction = output<{ row: Row; action: 'detail' | 'open' }>();

  /** Sous quel nom mémoriser la disposition ; vide = elle est oubliée en quittant la page */
  storageKey = input('');

  layout = linkedSignal<ColumnLayout>(() => this.loadLayout(this.storageKey()));
  dragged = signal('');
  private resizing: { id: string; startX: number; startWidth: number; sign: number } | null = null;

  /** Colonnes dans l'ordre choisi ; une colonne ajoutée depuis à la requête se range à la fin. */
  cols = computed<Column[]>(() => {
    const rank = (id: string) => {
      const i = this.layout().order.indexOf(id);
      return i < 0 ? Infinity : i;
    };
    return this.table()
      .cols.map((c, i) => ({ c, i }))
      .sort((a, b) => rank(a.c.id) - rank(b.c.id) || a.i - b.i)
      .map(({ c }) => c);
  });

  readonly pageSizes = [10, 25, 50, 100];
  readonly format = formatValue;

  search = signal('');
  sortCol = signal('');
  sortDir = signal<1 | -1>(1);
  pageSize = signal(10);
  private wantedPage = signal(1);

  /** Vide si la requête n'a plus la colonne choisie. */
  private groupCol = computed(() => (this.table().cols.some((c) => c.id === this.subtotalBy()) ? this.subtotalBy() : ''));

  private rows = computed(() => {
    const { cols, rows } = this.table();
    const term = this.search().trim().toLowerCase();
    const found = term
      ? rows.filter((r) => cols.some((c) => formatValue(r[c.id], c.type).toLowerCase().includes(term)))
      : rows;
    const col = this.sortCol();
    const group = this.groupCol();
    if (!col && !group) return found;
    // Les groupes restent entiers : le tri demandé s'applique à l'intérieur de chacun
    return [...found].sort((a, b) => {
      const byGroup = group ? compareCells(a[group], b[group]) : 0;
      const dir = this.sortDir();
      if (byGroup) return col === group ? byGroup * dir : byGroup;
      return col ? compareCells(a[col], b[col]) * dir : 0;
    });
  });

  total = computed(() => this.rows().length);
  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  /** Reste valide même si un filtre réduit le nombre de pages. */
  page = computed(() => Math.min(this.wantedPage(), this.pages()));
  visible = computed(() => {
    const start = (this.page() - 1) * this.pageSize();
    return this.rows().slice(start, start + this.pageSize());
  });

  /** Lignes de la page ; la dernière de chaque groupe porte le sous-total du groupe entier. */
  lines = computed(() => {
    const group = this.groupCol();
    const start = (this.page() - 1) * this.pageSize();
    return this.visible().map((row, i) => {
      const next = this.rows()[start + i + 1];
      const last = group && (!next || next[group] !== row[group]);
      return { row, subtotal: last ? this.sums(this.rows().filter((r) => r[group] === row[group])) : null };
    });
  });

  /** Totaux de toutes les lignes trouvées, pas seulement de la page affichée. */
  totals = computed(() => this.sums(this.rows()));

  private sums(rows: Row[]): string[] {
    return this.cols().map((c) =>
      c.type === 'amount' || c.type === 'number'
        ? formatValue(rows.reduce((sum, r) => sum + (Number(r[c.id]) || 0), 0), c.type)
        : '',
    );
  }

  /** Nom du groupe, écrit dans la première colonne de son sous-total. */
  groupName(row: Row): string {
    const col = this.cols().find((c) => c.id === this.groupCol());
    return col ? formatValue(row[col.id], col.type) : '';
  }

  readonly levelIcons = { good: '✓', warn: '!', bad: '✕' };

  /** Présentation d'une cellule : la première règle respectée l'emporte. */
  mark(row: Row, columnId: string): { css: string; icon: string } {
    const rule = this.rules().find(
      (r) => r.columnId === columnId && r.value.trim() && matches(row[columnId], r.operator, r.value),
    );
    if (!rule) return { css: '', icon: '' };
    if (rule.look === 'bold') return { css: 'bold', icon: '' };
    return rule.look === 'icon'
      ? { css: 'mark-' + rule.level, icon: this.levelIcons[rule.level] }
      : { css: rule.level, icon: '' };
  }

  // ---------- Ordre et largeur des colonnes ----------

  moveColumn(id: string, targetId: string | undefined): void {
    if (!id || !targetId || id === targetId) return;
    const ids = this.cols().map((c) => c.id);
    const to = ids.indexOf(targetId);
    const order = ids.filter((x) => x !== id);
    order.splice(to, 0, id);
    this.saveLayout({ ...this.layout(), order });
  }

  /** Au clavier : Alt + flèche déplace la colonne, Maj + flèche change sa largeur. */
  onHeaderKey(event: KeyboardEvent, index: number, header: HTMLElement): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const rtl = getComputedStyle(header).direction === 'rtl';
    const step = (event.key === 'ArrowRight') === !rtl ? 1 : -1;
    const id = this.cols()[index].id;
    if (event.altKey) this.moveColumn(id, this.cols()[index + step]?.id);
    else if (event.shiftKey) {
      this.setWidth(id, header.offsetWidth + step * 16);
      this.saveLayout(this.layout());
    } else return;
    event.preventDefault();
  }

  startResize(event: PointerEvent, id: string, header: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    const sign = getComputedStyle(header).direction === 'rtl' ? -1 : 1;
    this.resizing = { id, startX: event.clientX, startWidth: header.offsetWidth, sign };
  }

  onPointerMove(event: PointerEvent): void {
    const r = this.resizing;
    if (r) this.setWidth(r.id, r.startWidth + (event.clientX - r.startX) * r.sign);
  }

  endResize(): void {
    if (!this.resizing) return;
    this.resizing = null;
    this.saveLayout(this.layout());
  }

  private setWidth(id: string, width: number): void {
    const widths = { ...this.layout().widths, [id]: Math.max(60, Math.min(800, Math.round(width))) };
    this.layout.update((l) => ({ ...l, widths }));
  }

  resetLayout(): void {
    this.saveLayout({ order: [], widths: {} });
  }

  customized = computed(() => this.layout().order.length > 0 || Object.keys(this.layout().widths).length > 0);

  private loadLayout(key: string): ColumnLayout {
    try {
      const saved = key ? JSON.parse(localStorage.getItem('cockpitng.grid.' + key) ?? 'null') : null;
      if (Array.isArray(saved?.order) && typeof saved.widths === 'object' && saved.widths) return saved;
    } catch {
      /* disposition illisible : on repart de celle de la requête */
    }
    return { order: [], widths: {} };
  }

  private saveLayout(layout: ColumnLayout): void {
    this.layout.set(layout);
    if (!this.storageKey()) return;
    try {
      localStorage.setItem('cockpitng.grid.' + this.storageKey(), JSON.stringify(layout));
    } catch {
      /* stockage indisponible : la disposition ne sera pas mémorisée */
    }
  }

  isNumber(type: string): boolean {
    return type !== 'text' && type !== 'date';
  }

  sortBy(id: string): void {
    if (this.sortCol() === id) this.sortDir.update((d) => (d === 1 ? -1 : 1));
    else {
      this.sortCol.set(id);
      this.sortDir.set(1);
    }
  }

  setSearch(value: string): void {
    this.search.set(value);
    this.wantedPage.set(1);
  }

  setPageSize(value: string): void {
    this.pageSize.set(Number(value));
    this.wantedPage.set(1);
  }

  go(delta: number): void {
    this.wantedPage.set(this.page() + delta);
  }
}
