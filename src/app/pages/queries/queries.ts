import { PluralPipe, t, TranslatePipe } from '../../services/i18n';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideAngularModule, Search, Plus, Share2, Lock, Pencil, Copy, Trash2, Sparkles } from 'lucide-angular';
import { LIMITS } from '../../services/limits';
import { QueryStore } from '../../services/query-store';
import { DashboardDataService } from '../../services/dashboard-data';
import { DataQuery } from '../../models/query';
import { DATA_SOURCES } from '../../services/demo-data';
import { QueryWizard } from '../../components/query-wizard/query-wizard';

@Component({
  selector: 'app-queries',
  imports: [TranslatePipe, PluralPipe, RouterLink, LucideAngularModule, QueryWizard],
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
  /** Requête dont on affiche les utilisations */
  opened = signal('');
  /** Requête en cours de modification ; undefined = création */
  editing = signal<{ query: DataQuery; widgets: number } | undefined>(undefined);

  constructor() {
    // Arrivée depuis la recherche générale : on n'affiche que la requête choisie
    inject(ActivatedRoute).queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const query = this.store.find(params.get('requete') ?? undefined);
      if (query) this.search.set(query.name);
    });
  }

  /** Requêtes mises en forme pour le tableau. */
  private rows = computed(() =>
    this.store.queries().map((q) => {
      const usages = this.dashboards.usagesOf(q.id);
      return {
      id: q.id,
      name: q.name,
      description: q.description,
      shared: q.shared,
      editable: q.editable !== false,
      sources: DATA_SOURCES.filter((s) => q.sourceIds.includes(s.id)).map((s) => s.label),
      transformations: q.transformations.length,
      usages,
      widgets: usages.reduce((n, d) => n + d.widgets.length, 0),
      modified: new Date(q.updatedAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
    }),
  );

  filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.rows().filter((q) =>
      (q.name + ' ' + q.description + ' ' + q.sources.join(' ')).toLowerCase().includes(term),
    );
  });

  private hasRoom(): boolean {
    if (!this.store.isFull()) return true;
    alert(t('Vous avez atteint la limite de {0} requêtes personnelles.', LIMITS.queries));
    return false;
  }

  create(): void {
    if (!this.hasRoom()) return;
    this.editing.set(undefined);
    this.wizardOpen.set(true);
  }

  edit(q: { id: string; widgets: number }): void {
    const query = this.store.find(q.id);
    if (!query) return;
    this.editing.set({ query, widgets: q.widgets });
    this.wizardOpen.set(true);
  }

  duplicate(q: { id: string }): void {
    if (this.hasRoom()) this.store.duplicate(q.id);
  }

  remove(q: { id: string; name: string; widgets: number }): void {
    const warning = q.widgets > 0
      ? t('Cette requête est utilisée par {0} widget(s). Supprimer quand même ?', q.widgets)
      : t('Supprimer la requête « {0} » ?', q.name);
    if (confirm(warning)) this.store.remove(q.id);
  }
}