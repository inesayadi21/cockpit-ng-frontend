import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Plus, Trash2, X } from 'lucide-angular';
import { DashboardConfig, FilterDef, REFRESH_OPTIONS } from '../../services/dashboard-data';
import { DATA_SOURCES } from '../../services/demo-data';
import { displayTable, queryFields } from '../../services/query-engine';
import { QueryStore } from '../../services/query-store';

/** Réglages du tableau de bord : général, filtres globaux, rafraîchissement. */
@Component({
  selector: 'app-dashboard-settings-modal',
  imports: [FormsModule, LucideAngularModule],
  templateUrl: './dashboard-settings-modal.html',
  styleUrl: './dashboard-settings-modal.css',
})
export class DashboardSettingsModal {
  private store = inject(QueryStore);
  config = input.required<DashboardConfig>();
  closed = output<void>();
  saved = output<DashboardConfig>();

  readonly icons = { Plus, Trash2, X };
  readonly sources = DATA_SOURCES;
  readonly refreshOptions = REFRESH_OPTIONS;
  readonly columnOptions = [1, 2, 3, 4, 6, 8, 12];
  readonly tabs = [
    { id: 'general', label: 'Général' },
    { id: 'filters', label: 'Filtres globaux' },
    { id: 'refresh', label: 'Rafraîchissement' },
  ];

  tab = signal('general');
  /** Copie de travail : rien n'est appliqué avant « Appliquer ». */
  draft = linkedSignal(() => structuredClone(this.config()));

  set(patch: Partial<DashboardConfig>): void {
    this.draft.update((d) => ({ ...d, ...patch }));
  }

  /** Widgets sur lesquels chaque filtre peut agir : ceux dont la requête contient le champ. */
  targets = computed(() => {
    const widgets = this.draft().widgets.flatMap((w) => {
      const query = this.store.find(w.queryId);
      return query ? [{ id: w.id, title: w.title, fields: queryFields(query).map((f) => f.id) }] : [];
    });
    return Object.fromEntries(
      this.draft().filters.map((f) => [f.id, widgets.filter((w) => f.fieldId && w.fields.includes(f.fieldId))]),
    );
  });

  toggleTarget(f: FilterDef, widgetId: string): void {
    const excluded = f.excludedWidgets ?? [];
    this.updateFilter(f.id, {
      excludedWidgets: excluded.includes(widgetId)
        ? excluded.filter((id) => id !== widgetId)
        : [...excluded, widgetId],
    });
  }

  addFilter(): void {
    const filter: FilterDef = {
      id: 'f-' + crypto.randomUUID(),
      label: 'Nouveau filtre',
      type: 'select',
      options: ['Tous'],
      value: 'Tous',
    };
    this.set({ filters: [...this.draft().filters, filter] });
  }

  updateFilter(id: string, patch: Partial<FilterDef>): void {
    this.set({
      filters: this.draft().filters.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, ...patch };
        // Changer de champ ou de type : les options et la valeur par défaut doivent suivre
        if ('fieldId' in patch || 'type' in patch) {
          const values = this.valuesOf(next.fieldId);
          if ('fieldId' in patch) next.valueMap = undefined;
          if ('fieldId' in patch || !next.options.length) {
            next.options = next.type === 'multiselect' ? values : ['Tous', ...values];
          }
          if (next.type === 'multiselect') next.options = next.options.filter((o) => o !== 'Tous');
          else if (next.type === 'select' && !next.options.length) next.options = ['Tous'];
          next.value = next.type === 'multiselect' ? [] : next.type === 'select' ? next.options[0] : '';
        }
        return next;
      }),
    });
  }

  removeFilter(id: string): void {
    this.set({ filters: this.draft().filters.filter((f) => f.id !== id) });
  }

  apply(): void {
    const d = this.draft();
    this.saved.emit({ ...d, name: d.name.trim() || this.config().name });
  }

  /** Valeurs distinctes d'un champ, lues dans les données de sa source. */
  private valuesOf(fieldId?: string): string[] {
    const source = DATA_SOURCES.find((s) => s.fields.some((f) => f.id === fieldId));
    if (!source || !fieldId) return [];
    const { rows } = displayTable({
      id: '', name: '', description: '', shared: false, updatedAt: '',
      sourceIds: [source.id], joins: [], conditions: [], transformations: [],
      selectedFieldIds: [fieldId], groupByFieldIds: [], aggregation: 'none', rowLimit: 1000,
    });
    return [...new Set(rows.map((r) => String(r[fieldId] ?? '')).filter(Boolean))].slice(0, 100);
  }
}
