import { Component, computed, inject, signal } from '@angular/core';
import { LucideAngularModule, Search, Plus, Share2, Lock, Pencil, Copy, Trash2, Sparkles } from 'lucide-angular';
import { QueryStore } from '../../services/query-store';
import { DashboardDataService } from '../../services/dashboard-data';
import { DATA_SOURCES } from '../../services/demo-data';
import { QueryWizard } from '../../components/query-wizard/query-wizard';

@Component({
  selector: 'app-queries',
  imports: [LucideAngularModule, QueryWizard],
  templateUrl: './queries.html',
  styleUrl: './queries.css',
})
export class Queries {
  private store = inject(QueryStore);
  private dashboards = inject(DashboardDataService);
  readonly SearchIcon = Search;
  readonly PlusIcon = Plus;
  readonly ShareIcon = Share2;
  readonly LockIcon = Lock;
  readonly EditIcon = Pencil;
  readonly CopyIcon = Copy;
  readonly TrashIcon = Trash2;
  readonly SparklesIcon = Sparkles;

  search = signal('');
  wizardOpen = signal(false);

  /** Requêtes mises en forme pour le tableau. */
  private rows = computed(() =>
    this.store.queries().map((q) => ({
      id: q.id,
      name: q.name,
      description: q.description,
      shared: q.shared,
      sources: DATA_SOURCES.filter((s) => q.sourceIds.includes(s.id)).map((s) => s.label),
      transformations: q.transformations.length,
      widgets: this.dashboards.countWidgetsUsing(q.id),
      modified: new Date(q.updatedAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
    })),
  );

  filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.rows().filter((q) =>
      (q.name + ' ' + q.description + ' ' + q.sources.join(' ')).toLowerCase().includes(term),
    );
  });

  duplicate(q: { id: string }): void {
    this.store.duplicate(q.id);
  }

  remove(q: { id: string; name: string; widgets: number }): void {
    const warning = q.widgets > 0
      ? `Cette requête est utilisée par ${q.widgets} widget(s). Supprimer quand même ?`
      : `Supprimer la requête « ${q.name} » ?`;
    if (confirm(warning)) this.store.remove(q.id);
  }
}