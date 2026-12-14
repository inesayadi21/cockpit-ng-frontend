import { Injectable, signal } from '@angular/core';

export interface DataQuery {
  id: number;
  name: string;
  description: string;
  sources: string[];
  shared: boolean;
  widgets: number;
  modified: string;
  transformations?: number; // badge ✨ (nombre de transformations)
}

@Injectable({ providedIn: 'root' })
export class QueryStore {
  readonly queries = signal<DataQuery[]>([
    { id: 1, name: "Chiffre d'affaires mensuel par client", description: 'CA TTC agrégé par mois, exercice en cours, factures validées.', sources: ['Factures'], shared: true, widgets: 4, modified: '10 juil. 2026' },
    { id: 2, name: 'Encours clients', description: 'Encours par client, trié par montant décroissant.', sources: ['Clients'], shared: false, widgets: 2, modified: '08 juil. 2026' },
    { id: 3, name: 'Répartition CA par secteur', description: "Part du CA par secteur d'activité client.", sources: ['Clients'], shared: true, widgets: 3, modified: '11 juil. 2026' },
    { id: 4, name: 'Activité par praticien', description: 'Nombre de rendez-vous et CA par praticien.', sources: ['Rendez-vous'], shared: true, widgets: 1, modified: '05 juil. 2026' },
    { id: 5, name: 'CA & encaissements par client', description: 'Vision consolidée des factures, profils clients et encaissements.', sources: ['Factures', 'Clients', 'Paiements'], shared: true, widgets: 0, modified: '14 juil. 2026', transformations: 2 },
  ]);

  private today(): string {
    return new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private nextId(): number {
    return Math.max(0, ...this.queries().map((q) => q.id)) + 1;
  }

  add(query: Omit<DataQuery, 'id' | 'widgets' | 'modified'>): void {
    this.queries.update((l) => [{ ...query, id: this.nextId(), widgets: 0, modified: this.today() }, ...l]);
  }

  duplicate(id: number): void {
    const src = this.queries().find((q) => q.id === id);
    if (!src) return;
    this.queries.update((l) => [
      { ...src, id: this.nextId(), name: src.name + ' (copie)', widgets: 0, modified: this.today() },
      ...l,
    ]);
  }

  remove(id: number): void {
    this.queries.update((l) => l.filter((q) => q.id !== id));
  }
}