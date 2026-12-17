import { Component, computed, input, signal } from '@angular/core';
import { compareCells, formatValue, Table } from '../../services/query-engine';

/** Tableau avec recherche, tri par colonne et pagination. */
@Component({
  selector: 'app-data-grid',
  templateUrl: './data-grid.html',
  styleUrl: './data-grid.css',
})
export class DataGrid {
  table = input.required<Table>();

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
