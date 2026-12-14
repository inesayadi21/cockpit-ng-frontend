import { Component, computed, inject, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { LucideAngularModule, X, Check, ChevronLeft, ChevronRight, Link2, Sparkles, Plus, Trash2 } from 'lucide-angular';
import { QueryStore } from '../../services/query-store';
import { CATALOG, CatalogField, sampleValue } from '../../services/source-catalog';

interface Field extends CatalogField { id: string; source: string; }
interface Col { id: string; label: string; }
type Row = Record<string, string | number>;
interface Relation { left: string; right: string; join: string; }
interface Criterion { field: string; op: string; value: string; }
interface Transform { type: string; field: string; param: string; }

const AGG_LABEL: Record<string, string> = { sum: 'Somme', avg: 'Moyenne', min: 'Minimum', max: 'Maximum', count: 'Comptage' };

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
  readonly operators = ['égal à', 'différent de', 'contient', 'supérieur à', 'inférieur à'];
  readonly joins = ['Interne', 'Gauche', 'Droite'];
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

  stagePreview = computed(() => this.run(false));
  finalPreview = computed(() => this.run(true));
  sortOptions = computed(() => this.finalPreview().cols);

  canSave = computed(() => this.name().trim().length > 0 && this.sources().length > 0 && this.selectedFields().length > 0);

  missing = computed(() => {
    const list: string[] = [];
    if (!this.name().trim()) list.push('un nom (étape 1)');
    if (!this.sources().length) list.push('au moins une source (étape 2)');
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
    this.store.add({
      name: this.name().trim(),
      description: this.description().trim(),
      sources: this.sources(),
      shared: this.shared(),
      transformations: this.transforms().length || undefined,
    });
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
    if (this.sortField() && !ok(this.sortField()) && this.sortField() !== 'agg') this.sortField.set('');
  }

  // ---- Relations ----
  addRelation(): void {
    const fields = this.allFields();
    const first = this.selectedCatalog()[0]?.name;
    const left = fields.find((f) => f.source === first)?.id ?? '';
    const right = fields.find((f) => f.source !== first)?.id ?? '';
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
  fmt(v: string | number | undefined): string {
    if (typeof v === 'number') return Number.isNaN(v) ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    return v ?? '';
  }
  private labelOf(id: string): string {
    return this.allFields().find((f) => f.id === id)?.label ?? id;
  }

  // ---- Simulation du traitement : Sources → Filtres → Transformations → Agrégation → Tri ----
  private match(v: string | number, op: string, value: string): boolean {
    const s = String(v).toLowerCase();
    const t = value.trim().toLowerCase();
    if (t === '') return true;
    switch (op) {
      case 'égal à': return s === t;
      case 'différent de': return s !== t;
      case 'contient': return s.includes(t);
      case 'supérieur à': return Number(v) > Number(value);
      case 'inférieur à': return Number(v) < Number(value);
      default: return true;
    }
  }

  private run(final: boolean): { cols: Col[]; rows: Row[] } {
    let cols: Col[] = this.chosenFields().map((f) => ({ id: f.id, label: f.label }));
    if (cols.length === 0) return { cols: [], rows: [] };

    let rows: Row[] = Array.from({ length: 12 }, (_, i) => {
      const row: Row = {};
      for (const f of this.allFields()) row[f.id] = sampleValue(f, i);
      return row;
    });

    for (const c of this.filters()) {
      if (c.field) rows = rows.filter((r) => this.match(r[c.field], c.op, c.value));
    }

    for (const t of this.transforms()) {
      if (!t.field) continue;
      switch (t.type) {
        case 'Renommage':
          cols = cols.map((c) => (c.id === t.field && t.param ? { ...c, label: t.param } : c));
          break;
        case 'Calcul (× valeur)': {
          const k = Number(t.param) || 1;
          const id = `calc:${t.field}`;
          if (!cols.some((c) => c.id === id)) cols = [...cols, { id, label: `${this.labelOf(t.field)} × ${k}` }];
          rows = rows.map((r) => ({ ...r, [id]: Number(r[t.field]) * k }));
          break;
        }
        case 'Majuscules':
          rows = rows.map((r) => ({ ...r, [t.field]: String(r[t.field]).toUpperCase() }));
          break;
        case 'Filtre post-jointure':
          rows = rows.filter((r) => this.match(r[t.field], 'contient', t.param));
          break;
      }
    }

    if (!final) return { cols, rows: rows.slice(0, 5) };

    const fn = this.aggFn();
    const af = this.aggField();
    if (fn !== 'none' && af) {
      const gb = this.groupBy();
      const groups = new Map<string, Row[]>();
      for (const r of rows) {
        const key = gb.map((g) => String(r[g])).join('|');
        const list = groups.get(key);
        if (list) list.push(r); else groups.set(key, [r]);
      }
      cols = [
        ...cols.filter((c) => gb.includes(c.id)),
        { id: 'agg', label: `${AGG_LABEL[fn]} de ${this.labelOf(af)}` },
      ];
      rows = [...groups.values()].map((g) => {
        const out: Row = {};
        for (const id of gb) out[id] = g[0][id];
        const nums = g.map((r) => Number(r[af]));
        const sum = nums.reduce((a, b) => a + b, 0);
        let v = 0;
        if (fn === 'count') v = g.length;
        else if (fn === 'sum') v = sum;
        else if (fn === 'avg') v = Math.round((sum / g.length) * 100) / 100;
        else if (fn === 'min') v = Math.min(...nums);
        else if (fn === 'max') v = Math.max(...nums);
        out['agg'] = v;
        return out;
      });
    }

    const sf = this.sortField();
    if (sf && cols.some((c) => c.id === sf)) {
      const dir = this.sortDir() === 'desc' ? -1 : 1;
      rows = [...rows].sort((a, b) => {
        const x = a[sf], y = b[sf];
        const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        return cmp * dir;
      });
    }

    return { cols, rows: rows.slice(0, Math.max(1, this.limit() || 1000)) };
  }
}