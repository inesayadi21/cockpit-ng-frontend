import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, Search, CircleHelp, Bell } from 'lucide-angular';
import { DashboardDataService } from '../../services/dashboard-data';
import { language, LANGUAGES, setLanguage, TranslatePipe } from '../../services/i18n';
import { QueryStore } from '../../services/query-store';

/** « Trésorerie » et « tresorerie » doivent donner le même résultat. */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

@Component({
  selector: 'app-topbar',
  imports: [TranslatePipe, RouterLink, LucideAngularModule],
  templateUrl: './topbar.html',
  styleUrl: './topbar.css',
  host: { '(document:keydown.escape)': 'close()' },
})
export class Topbar {
  private data = inject(DashboardDataService);
  private queries = inject(QueryStore);

  readonly SearchIcon = Search;
  readonly HelpIcon = CircleHelp;
  readonly BellIcon = Bell;

  readonly language = language;
  readonly languages = LANGUAGES;
  readonly setLanguage = setLanguage;

  search = signal('');
  help = signal(false);
  // TODO : à remplir quand le backend enverra les notifications de partage
  bell = signal(false);

  results = computed(() => {
    const term = plain(this.search().trim());
    if (!term) return null;
    const found = (x: { name: string; description: string }) => plain(x.name + ' ' + x.description).includes(term);
    return {
      dashboards: this.data.summaries.filter((d) => !d.archived && found(d)).slice(0, 6),
      queries: this.queries.queries().filter(found).slice(0, 6),
    };
  });

  close(): void {
    this.search.set('');
    this.help.set(false);
    this.bell.set(false);
  }
}
