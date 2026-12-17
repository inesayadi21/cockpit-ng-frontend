import { t } from './i18n';
import { Injectable, signal } from '@angular/core';
import { DataQuery } from '../models/query';
import { online, send, serverQueries } from './api';
import { audit } from './audit-log';
import { LIMITS } from './limits';
import { DEMO_QUERIES } from './demo-data';

@Injectable({ providedIn: 'root' })
export class QueryStore {
  private readonly STORAGE_KEY = 'cockpitng.queries.v1';

  readonly queries = online ? serverQueries : signal<DataQuery[]>(this.load());

  find(id: string | undefined): DataQuery | undefined {
    return this.queries().find((q) => q.id === id);
  }

  /** Vrai si l'utilisateur a atteint son nombre maximum de requêtes personnelles. */
  isFull(): boolean {
    return this.queries().filter((q) => !q.shared).length >= LIMITS.queries;
  }

  add(query: Omit<DataQuery, 'id' | 'updatedAt'>): void {
    audit('Création de requête', query.name);
    this.insert({ ...query, id: this.newId(), updatedAt: new Date().toISOString() });
  }

  private insert(query: DataQuery): void {
    const { editable: _, ...mine } = query; // une copie est toujours à moi
    this.save([mine, ...this.queries()]);
    if (online) send('POST', '/queries', () => mine);
  }

  /** Garde le même identifiant : les widgets qui utilisent la requête suivent la modification. */
  update(id: string, query: Omit<DataQuery, 'id' | 'updatedAt'>): void {
    audit('Modification de requête', query.name);
    if (online) send('PUT', '/queries/' + id, () => query);
    this.save(
      this.queries().map((q) =>
        q.id === id ? { ...query, id, updatedAt: new Date().toISOString() } : q,
      ),
    );
  }

  /** Ajoute une requête importée ; renvoie l'identifiant à utiliser (le sien, sauf s'il est déjà pris). */
  adopt(query: DataQuery): string {
    const content = (q: DataQuery) => JSON.stringify({ ...q, updatedAt: '', editable: undefined });
    const twin = this.find(query.id);
    if (twin && content(twin) === content(query)) return query.id;
    // Sur le serveur, l'identifiant peut être pris par une requête que je ne vois pas
    const id = twin || online ? this.newId() : query.id;
    this.insert({ ...query, id });
    return id;
  }

  duplicate(id: string): void {
    const src = this.find(id);
    if (!src) return;
    this.add({ ...structuredClone(src), name: src.name + ' ' + t('(copie)') });
  }

  remove(id: string): void {
    const query = this.find(id);
    if (query) audit('Suppression de requête', query.name);
    if (online) send('DELETE', '/queries/' + id);
    this.save(this.queries().filter((q) => q.id !== id));
  }

  private newId(): string {
    return 'q-' + crypto.randomUUID();
  }

  private load(): DataQuery[] {
    try {
      const saved = JSON.parse(localStorage.getItem(this.STORAGE_KEY) ?? 'null');
      if (Array.isArray(saved)) return saved;
    } catch {
      /* stockage indisponible ou corrompu : on garde les requêtes de démonstration */
    }
    return DEMO_QUERIES;
  }

  private save(list: DataQuery[]): void {
    this.queries.set(list);
    if (online) return;
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
    } catch {
      /* ignore */
    }
  }
}
