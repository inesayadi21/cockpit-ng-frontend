import { Component, computed, inject, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { LucideAngularModule, X, Check, ChevronLeft, ChevronRight, Link2, Sparkles, Plus, Trash2 } from 'lucide-angular';
import { QueryStore } from '../../services/query-store';
import { CATALOG, CatalogField } from '../../services/source-catalog';
import { displayTable, resultTable } from '../../services/query-engine';
import { Aggregation, DataQuery, FilterOperator, QueryJoin, QueryTransformation } from '../../models/query';

interface Field extends CatalogField { id: string; source: string; }
interface Relation { left: string; right: string; join: string; }
interface Criterion { field: string; op: string; value: string; }
interface Transform { type: string; field: string; param: string; }

const OPERATORS: Record<string, FilterOperator> = {
  'égal à': 'eq', 'différent de': 'neq', 'contient': 'contains', 'supérieur à': 'gt', 'inférieur à': 'lt',
};
const JOINS: Record<string, QueryJoin['type']> = { Interne: 'inner', Gauche: 'left', Droite: 'right' };

/** « Factures.f-montant » (identifiant de l'assistant) → « f-montant » (identifiant du moteur). */
const fieldId = (id: string) => id.slice(id.indexOf('.') + 1);

@Component({
  selector: 'app-query-wizard',
  imports: [LucideAngularModule, NgTemplateOutlet],
  templateUrl: './query-wizard.html',
  styleUrl: './query-wizard.css',
})
export class QueryWizard {
  private store = inject(QueryStore);
  closed = output<void>();

  readonly CloseIcon = X;
  readonly CheckIcon = Check;
  readonly PrevIcon = ChevronLeft;
  readonly NextIcon = ChevronRight;
  readonly LinkIcon = Link2;
  readonly SparklesIcon = Sparkles;
  readonly PlusIcon = Plus;
  readonly TrashIcon = Trash2;

  readonly catalog = CATALOG;
  readonly steps = ['Nom & description', 'Sources', 'Relations', 'Champs', 'Filtres',
    'Transformations', 'Regroupement', 'Tri', 'Valider'];
  readonly operators = Object.keys(OPERATORS);
  readonly joins = Object.keys(JOINS);
  readonly transformTypes = ['Renommage', 'Calcul (× valeur)', 'Majuscules', 'Filtre post-jointure'];
  readonly aggOptions = [
    { v: 'none', l: 'Aucune (somme par défaut visuelle)' },
    { v: 'sum', l: 'Somme' }, { v: 'avg', l: 'Moyenne' }, { v: 'min', l: 'Minimum' },
    { v: 'max', l: 'Maximum' }, { v: 'count', l: 'Comptage' },
  ];

  // ---- État du formulaire ----
  step = signal(1);
  name = signal('');
  description = signal('');
  shared = signal(false);
  sources = signal<string[]>([]);
  relations = signal<Relation[]>([]);
  selectedFields = signal<string[]>([]);
  filters = signal<Criterion[]>([]);
  transforms = signal<Transform[]>([]);
  groupBy = signal<string[]>([]);
  aggFn = signal('none');
  aggField = signal('');
  sortField = signal('');
  sortDir = signal('asc');
  limit = signal(1000);

  // ---- Valeurs calculées ----
  stepLabel = computed(() => this.steps[this.step() - 1]);

  selectedCatalog = computed(() => CATALOG.filter((c) => this.sources().includes(c.name)));

  allFields = computed<Field[]>(() =>
    this.selectedCatalog().flatMap((c) => c.fields.map((f) => ({ ...f, id: `${c.name}.${f.key}`, source: c.name }))),
  );

  chosenFields = computed(() => this.allFields().filter((f) => this.selectedFields().includes(f.id)));

  aggFieldOptions = computed(() =>
    this.aggFn() === 'count' ? this.chosenFields() : this.chosenFields().filter((f) => f.type === 'number'),
  );

  /** La requête telle qu'elle sera enregistrée : l'aperçu exécute exactement la même chose que les widgets. */
  definition = computed<DataQuery>(() => this.buildQuery());
  stagePreview = computed(() => {
    const { cols, rows } = displayTable(this.definition());
    return { cols, rows: rows.slice(0, 5) };
  });
  finalPreview = computed(() => {
    const { cols, rows } = resultTable(this.definition());
    return { cols, rows: rows.slice(0, 20) };
  });
  sortOptions = computed(() => this.finalPreview().cols);

  canSave = computed(() => this.missing().length === 0);

  /**
   * Sources qu'aucune relation ne rattache à la première.
   * Sans relation, chaque ligne de l'une est combinée à TOUTES les lignes de l'autre :
   * les totaux seraient multipliés, donc faux.
   */
  unlinkedSources = computed(() => {
    const sourceOf = (fieldId: string) => this.allFields().find((f) => f.id === fieldId)?.source;
    const links = this.relations().map((r) => [sourceOf(r.left), sourceOf(r.right)]);
    const linked = new Set<string | undefined>(this.sources().slice(0, 1));
    for (let size = 0; size !== linked.size; ) {
      size = linked.size;
      for (const [a, b] of links) {
        if (linked.has(a)) linked.add(b);
        else if (linked.has(b)) linked.add(a);
      }
    }
    return this.sources().filter((s) => !linked.has(s));
  });

  missing = computed(() => {
    const list: string[] = [];
    if (!this.name().trim()) list.push('un nom (étape 1)');
    if (!this.sources().length) list.push('au moins une source (étape 2)');
    if (this.unlinkedSources().length) {
      list.push(`une relation pour ${this.unlinkedSources().join(', ')} (étape 3)`);
    }
    if (!this.selectedFields().length) list.push('au moins un champ (étape 4)');
    return list;
  });

  // ---- Navigation libre ----
  goTo(n: number): void {
    this.step.set(n);
  }
  next(): void {
    if (this.step() < 9) this.step.update((s) => s + 1);
  }
  prev(): void {
    if (this.step() > 1) this.step.update((s) => s - 1);
  }

  save(): void {
    if (!this.canSave()) return;
    const { id, updatedAt, ...query } = this.definition();
    this.store.add(query);
    this.closed.emit();
  }

  // ---- Sources ----
  toggleSource(name: string): void {
    const next = this.sources().includes(name) ? this.sources().filter((s) => s !== name) : [...this.sources(), name];
    this.sources.set(next);
    const ok = (id: string) => next.some((s) => id.startsWith(s + '.'));
    this.selectedFields.update((l) => l.filter(ok));
    this.filters.update((l) => l.filter((f) => ok(f.field)));
    this.transforms.update((l) => l.filter((t) => ok(t.field)));
    this.groupBy.update((l) => l.filter(ok));
    this.relations.update((l) => l.filter((r) => ok(r.left) && ok(r.right)));
    if (!ok(this.aggField())) this.aggField.set('');
    if (!this.sortOptions().some((c) => c.id === this.sortField())) this.sortField.set('');
  }

  // ---- Relations ----
  addRelation(): void {
    const fields = this.allFields();
    const target = this.unlinkedSources()[0] ?? this.sources()[1];
    const others = fields.filter((f) => f.source !== target);
    const targets = fields.filter((f) => f.source === target);
    // On propose d'abord deux champs qui portent le même nom (ex. « ID client » des deux côtés)
    const same = others.find((o) => targets.some((f) => f.label === o.label));
    const left = (same ?? others[0])?.id ?? '';
    const right = (targets.find((f) => f.label === same?.label) ?? targets[0])?.id ?? '';
    this.relations.update((l) => [...l, { left, right, join: 'Interne' }]);
  }
  setRelation(i: number, key: keyof Relation, v: string): void {
    this.relations.update((l) => l.map((r, k) => (k === i ? { ...r, [key]: v } : r)));
  }
  removeRelation(i: number): void {
    this.relations.update((l) => l.filter((_, k) => k !== i));
  }

  // ---- Champs ----
  toggleField(id: string): void {
    this.selectedFields.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
    if (!this.selectedFields().includes(id)) {
      this.groupBy.update((l) => l.filter((x) => x !== id));
      if (this.aggField() === id) this.aggField.set('');
    }
  }

  // ---- Filtres ----
  addFilter(): void {
    this.filters.update((l) => [...l, { field: this.allFields()[0]?.id ?? '', op: this.operators[0], value: '' }]);
  }
  setFilter(i: number, key: keyof Criterion, v: string): void {
    this.filters.update((l) => l.map((c, k) => (k === i ? { ...c, [key]: v } : c)));
  }
  removeFilter(i: number): void {
    this.filters.update((l) => l.filter((_, k) => k !== i));
  }

  // ---- Transformations ----
  addTransform(): void {
    this.transforms.update((l) => [...l, { type: this.transformTypes[0], field: this.chosenFields()[0]?.id ?? '', param: '' }]);
  }
  setTransform(i: number, key: keyof Transform, v: string): void {
    this.transforms.update((l) => l.map((t, k) => (k === i ? { ...t, [key]: v } : t)));
  }
  removeTransform(i: number): void {
    this.transforms.update((l) => l.filter((_, k) => k !== i));
  }
  paramHint(type: string): string {
    switch (type) {
      case 'Renommage': return 'Nouveau nom';
      case 'Calcul (× valeur)': return 'Facteur (ex : 1.19)';
      case 'Filtre post-jointure': return 'Texte contenu';
      default: return '(aucun paramètre)';
    }
  }

  // ---- Regroupement ----
  toggleGroup(id: string): void {
    this.groupBy.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }
  setAggFn(v: string): void {
    this.aggFn.set(v);
    if (!this.aggFieldOptions().some((f) => f.id === this.aggField())) this.aggField.set('');
  }

  // ---- Affichage ----
  plural(n: number, word: string): string {
    return `${n} ${word}${n > 1 ? 's' : ''}`;
  }
  fmt(v: string | number | null | undefined): string {
    if (typeof v === 'number') return Number.isNaN(v) ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    return v ?? '';
  }
  private labelOf(id: string): string {
    return this.allFields().find((f) => f.id === id)?.label ?? id;
  }

  // ---- Construction de la requête ----
  private buildQuery(): DataQuery {
    const fields = this.allFields();
    const sourceOf = (id: string) => {
      const name = fields.find((f) => f.id === id)?.source;
      return CATALOG.find((c) => c.name === name)?.id ?? '';
    };
    const agg = this.aggFn() as Aggregation;

    return {
      id: '',
      updatedAt: '',
      name: this.name().trim(),
      description: this.description().trim(),
      shared: this.shared(),
      sourceIds: this.sources().flatMap((name) => CATALOG.find((c) => c.name === name)?.id ?? []),
      joins: this.relations()
        .filter((r) => r.left && r.right)
        .map((r, i) => ({
          id: `join-${i}`,
          leftSourceId: sourceOf(r.left),
          leftFieldId: fieldId(r.left),
          type: JOINS[r.join],
          rightSourceId: sourceOf(r.right),
          rightFieldId: fieldId(r.right),
        })),
      selectedFieldIds: this.selectedFields().map(fieldId),
      conditions: this.filters()
        .filter((c) => c.field && c.value.trim())
        .map((c, i) => ({
          id: `cond-${i}`,
          fieldId: fieldId(c.field),
          operator: OPERATORS[c.op],
          value: c.value.trim(),
          logical: 'AND' as const,
        })),
      transformations: this.transforms().flatMap((t, i) => this.buildTransform(t, i)),
      groupByFieldIds: this.groupBy().map(fieldId),
      aggregation: agg,
      aggregationFieldId: agg !== 'none' && this.aggField() ? fieldId(this.aggField()) : undefined,
      sort: this.sortField()
        ? { fieldId: this.sortField(), direction: this.sortDir() as 'asc' | 'desc' }
        : undefined,
      rowLimit: Math.max(1, this.limit() || 1000),
    };
  }

  private buildTransform(t: Transform, i: number): QueryTransformation[] {
    const param = t.param.trim();
    const base = { id: `transform-${i}`, fieldId: fieldId(t.field) };
    if (!t.field) return [];
    switch (t.type) {
      case 'Renommage':
        return param ? [{ ...base, type: 'rename', outputLabel: param }] : [];
      case 'Calcul (× valeur)': {
        // « 1,19 » et « 1.19 » sont acceptés
        const k = Number(param.replace(',', '.'));
        if (!param || Number.isNaN(k)) return [];
        return [{ ...base, type: 'calculated', outputLabel: `${this.labelOf(t.field)} × ${param}`, formula: `${base.fieldId} * ${k}` }];
      }
      case 'Majuscules':
        return [{ ...base, type: 'uppercase' }];
      case 'Filtre post-jointure':
        return param ? [{ ...base, type: 'filterRows', operator: 'contains', value: param }] : [];
      default:
        return [];
    }
  }
}
