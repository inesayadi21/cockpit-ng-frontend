import { Component, computed, inject, signal } from '@angular/core';
import { LucideAngularModule, Search, Plus, Share2, Lock, Pencil, Copy, Trash2, Sparkles } from 'lucide-angular';
import { DataQuery, QueryStore } from '../../services/query-store';
import { QueryWizard } from '../../components/query-wizard/query-wizard';

@Component({
  selector: 'app-queries',
  imports: [LucideAngularModule, QueryWizard],
  templateUrl: './queries.html',
  styleUrl: './queries.css',
})
export class Queries {
  private store = inject(QueryStore);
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

  filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.store.queries().filter((q) =>
      (q.name + ' ' + q.description + ' ' + q.sources.join(' ')).toLowerCase().includes(term),
    );
  });

  duplicate(q: DataQuery): void {
    this.store.duplicate(q.id);
  }

  remove(q: DataQuery): void {
    const warning = q.widgets > 0
      ? `Cette requête est utilisée par ${q.widgets} widget(s). Supprimer quand même ?`
      : `Supprimer la requête « ${q.name} » ?`;
    if (confirm(warning)) this.store.remove(q.id);
  }
}