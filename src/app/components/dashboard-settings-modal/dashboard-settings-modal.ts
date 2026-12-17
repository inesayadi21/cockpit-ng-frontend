import { PluralPipe, TranslatePipe } from '../../services/i18n';
import { DialogFocus } from '../../directives/dialog-focus';
import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule, Plus, Trash2, X } from 'lucide-angular';
import { DashboardConfig, DashboardDataService, FilterDef, REFRESH_OPTIONS } from '../../services/dashboard-data';
import { PERIODS } from '../../services/dashboard-filters';
import { DATA_SOURCES } from '../../services/demo-data';
import { fieldValues, queryFields } from '../../services/query-engine';
import { QueryStore } from '../../services/query-store';

/** Réglages du tableau de bord : général, filtres globaux, rafraîchissement. */
@Component({
  selector: 'app-dashboard-settings-modal',
  host: { '(document:keydown.escape)': 'closed.emit()' },
  imports: [TranslatePipe, PluralPipe, DatePipe, FormsModule, LucideAngularModule, DialogFocus],
  templateUrl: './dashboard-settings-modal.html',
  styleUrl: './dashboard-settings-modal.css',
})
export class DashboardSettingsModal {
  private store = inject(QueryStore);
  config = input.required<DashboardConfig>();
  closed = output<void>();
  saved = output<DashboardConfig>();
  restored = output<DashboardConfig>();

  readonly icons = { Plus, Trash2, X };
  readonly sources = DATA_SOURCES;
  readonly refreshOptions = REFRESH_OPTIONS;
  readonly columnOptions = Array.from({ length: 12 }, (_, i) => i + 1);
  readonly tabs = [
    { id: 'general', label: 'Général' },
    { id: 'filters', label: 'Filtres globaux' },
    { id: 'refresh', label: 'Rafraîchissement' },
    { id: 'versions', label: 'Versions' },
  ];

  private data = inject(DashboardDataService);
  versions = computed(() => this.data.getVersions(this.config().id));

  showTab(id: string) {
    this.tab.set(id);
    if (id === 'versions') this.data.loadVersions(this.config().id);
  }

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
          const values = next.fieldId ? fieldValues(next.fieldId) : [];
          if ('fieldId' in patch) next.valueMap = undefined;
          if ('fieldId' in patch || !next.options.length || f.type === 'period') {
            next.options = next.type === 'multiselect' ? values : ['Tous', ...values];
          }
          if (next.type === 'period') next.options = PERIODS;
          else if (next.type === 'multiselect') next.options = next.options.filter((o) => o !== 'Tous');
          else if (next.type === 'select' && !next.options.length) next.options = ['Tous'];
          next.value = next.type === 'multiselect' ? [] : ['select', 'period'].includes(next.type) ? next.options[0] : '';
        }
        return next;
      }),
    });
  }

  /** Valeur par défaut d'un filtre à choix multiples */
  toggleDefault(f: FilterDef, option: string): void {
    const chosen = [f.value].flat();
    this.updateFilter(f.id, {
      value: chosen.includes(option) ? chosen.filter((o) => o !== option) : [...chosen, option],
    });
  }

  bound(f: FilterDef, index: 0 | 1): string {
    return String(f.value).split(',')[index] ?? '';
  }

  setBound(f: FilterDef, index: 0 | 1, value: string | number | null): void {
    const range = [this.bound(f, 0), this.bound(f, 1)];
    range[index] = String(value ?? '');
    this.updateFilter(f.id, { value: range.join(',') });
  }

  removeFilter(id: string): void {
    this.set({ filters: this.draft().filters.filter((f) => f.id !== id) });
  }

  apply(): void {
    const d = this.draft();
    this.saved.emit({ ...d, name: d.name.trim() || this.config().name });
  }
}
