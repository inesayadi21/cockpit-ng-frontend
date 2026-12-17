import { Component, computed, input, output, signal } from '@angular/core';
import { CellRule } from '../../services/dashboard-data';
import { compareCells, formatValue, matches, Row, Table } from '../../services/query-engine';

/** Tableau avec recherche, tri par colonne et pagination. */
@Component({
  selector: 'app-data-grid',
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

  readonly pageSizes = [10, 25, 50, 100];
  readonly format = formatValue;

  search = signal('');
  sortCol = signal('');
  sortDir = signal<1 | -1>(1);
  pageSize = signal(10);
  private wantedPage = signal(1);

  private rows = computed(() => {
    const { cols, rows } = this.table();
    const term = this.search().trim().toLowerCase();
    const found = term
      ? rows.filter((r) => cols.some((c) => formatValue(r[c.id], c.type).toLowerCase().includes(term)))
      : rows;
    const col = this.sortCol();
    return col ? [...found].sort((a, b) => compareCells(a[col], b[col]) * this.sortDir()) : found;
  });

  total = computed(() => this.rows().length);
  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  /** Reste valide même si un filtre réduit le nombre de pages. */
  page = computed(() => Math.min(this.wantedPage(), this.pages()));
  visible = computed(() => {
    const start = (this.page() - 1) * this.pageSize();
    return this.rows().slice(start, start + this.pageSize());
  });

  /** Totaux de toutes les lignes trouvées, pas seulement de la page affichée. */
  totals = computed(() =>
    this.table().cols.map((c) =>
      c.type === 'amount' || c.type === 'number'
        ? formatValue(
            this.rows().reduce((sum, r) => sum + (Number(r[c.id]) || 0), 0),
            c.type,
          )
        : '',
    ),
  );

  /** Couleur d'une cellule : la première règle respectée l'emporte. */
  level(row: Row, columnId: string): string {
    const rule = this.rules().find(
      (r) => r.columnId === columnId && r.value.trim() && matches(row[columnId], r.operator, r.value),
    );
    return rule?.level ?? '';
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
