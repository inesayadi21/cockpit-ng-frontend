import { LIMITS } from '../../services/limits';
import { DialogFocus } from '../../directives/dialog-focus';
import { plural, t, TranslatePipe } from '../../services/i18n';
import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { LucideAngularModule, X, Check, ChevronLeft, ChevronRight, Link2, Sparkles, Plus, Trash2 } from 'lucide-angular';
import { QueryStore } from '../../services/query-store';
import { account } from '../../services/api';
import { CATALOG, CatalogField } from '../../services/source-catalog';
import { displayTable, evaluateFormula, resultTable } from '../../services/query-engine';
import { Aggregation, DataQuery, FilterOperator, QueryJoin, QueryTransformation } from '../../models/query';

interface Field extends CatalogField { id: string; source: string; }
interface Relation { left: string; right: string; join: string; }
interface Criterion { field: string; op: string; value: string; logical: 'AND' | 'OR'; parametric?: boolean; }
interface Transform {
  type: string;
  field: string;
  /** Nouveau nom, facteur, texte cherché, format ou formule selon le type */
  param: string;
  /** Nom de la colonne calculée (formule seulement) */
  name?: string;
}

const OPERATORS: Record<string, FilterOperator> = {
  'égal à': 'eq', 'différent de': 'neq', 'contient': 'contains', 'supérieur à': 'gt', 'inférieur à': 'lt',
  'dans la liste': 'in',
};
const JOINS: Record<string, QueryJoin['type']> = { Interne: 'inner', Gauche: 'left', Droite: 'right', Complète: 'full' };

/** « Factures.f-montant » (identifiant de l'assistant) → « f-montant » (identifiant du moteur). */
const fieldId = (id: string) => id.slice(id.indexOf('.') + 1);

/** L'inverse : « f-montant » → « Factures.f-montant ». */
const wizardId = (id: string) => {
  const source = CATALOG.find((c) => c.fields.some((f) => f.key === id));
  return source ? `${source.name}.${id}` : '';
};

/** Retrouve le libellé de l'assistant à partir de la valeur du moteur. */
const labelFor = <T>(labels: Record<string, T>, value: T) =>
  Object.keys(labels).find((label) => labels[label] === value) ?? Object.keys(labels)[0];

const FORMATS: { id: NonNullable<QueryTransformation['format']>; label: string; date: boolean }[] = [
  { id: 'year', label: 'Année', date: true },
  { id: 'quarter', label: 'Trimestre', date: true },
  { id: 'month', label: 'Mois', date: true },
  { id: 'round', label: 'Arrondi à l’unité', date: false },
];

@Component({
  selector: 'app-query-wizard',
  host: { '(document:keydown.escape)': 'closed.emit()' },
  imports: [TranslatePipe, LucideAngularModule, NgTemplateOutlet, DialogFocus],
  templateUrl: './query-wizard.html',
  styleUrl: './query-wizard.css',
})
export class QueryWizard implements OnInit {
  private store = inject(QueryStore);
  /** Requête à modifier ; absente pour une création. */
  query = input<DataQuery>();
  /** Nombre de widgets qui utilisent la requête (pour prévenir avant d'enregistrer) */
  widgets = input(0);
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
  readonly transformTypes = ['Renommage', 'Calcul (× valeur)', 'Formule', 'Format', 'Majuscules', 'Filtre post-jointure'];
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
  /** Le catalogue partagé est réservé à l'administrateur (le serveur le vérifie aussi). Sans serveur : pas de restriction. */
  private wasShared = signal(false);
  canShare = computed(() => !account() || account()!.admin || this.wasShared());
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
    if (!this.name().trim()) list.push(t('un nom (étape 1)'));
    if (!this.sources().length) list.push(t('au moins une source (étape 2)'));
    if (this.unlinkedSources().length) {
      list.push(t('une relation pour {0} (étape 3)', this.unlinkedSources().join(', ')));
    }
    if (!this.selectedFields().length) list.push(t('au moins un champ (étape 4)'));
    if (this.transforms().some((t) => this.formulaError(t))) list.push(t('une formule correcte (étape 6)'));
    return list;
  });

  ngOnInit(): void {
    const q = this.query();
    if (q) this.load(q);
  }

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
    const existing = this.query();
    if (existing) this.store.update(existing.id, query);
    else this.store.add(query);
    this.closed.emit();
  }

  // ---- Sources ----
  toggleSource(name: string): void {
    const next = this.sources().includes(name) ? this.sources().filter((s) => s !== name) : [...this.sources(), name];
    this.sources.set(next);
    const ok = (id: string) => next.some((s) => id.startsWith(s + '.'));
    this.selectedFields.update((l) => l.filter(ok));
    this.filters.update((l) => l.filter((f) => ok(f.field)));
    this.transforms.update((l) =>
      l.filter((t) => (t.type === 'Formule' ? this.compileFormula(t.param) !== null : ok(t.field))),
    );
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

  /** Champs cochés, dans l'ordre des colonnes du résultat. */
  orderedFields = computed(() =>
    this.selectedFields().flatMap((id) => this.allFields().find((f) => f.id === id) ?? []),
  );
  draggedField = signal<string | null>(null);

  /** Place un champ juste à l'endroit occupé par un autre. */
  moveField(id: string, targetId: string | undefined): void {
    if (!targetId || id === targetId) return;
    this.selectedFields.update((list) => {
      const to = list.indexOf(targetId);
      const next = list.filter((x) => x !== id);
      next.splice(to, 0, id);
      return next;
    });
  }

  // ---- Filtres ----
  addFilter(): void {
    this.filters.update((l) => [...l, { field: this.allFields()[0]?.id ?? '', op: this.operators[0], value: '', logical: 'AND' }]);
  }
  setFilter(i: number, key: keyof Criterion, v: string): void {
    this.filters.update((l) => l.map((c, k) => (k === i ? { ...c, [key]: v } : c)));
  }
  setParametric(i: number, parametric: boolean): void {
    this.filters.update((l) => l.map((c, k) => (k === i ? { ...c, parametric } : c)));
  }
  removeFilter(i: number): void {
    this.filters.update((l) => l.filter((_, k) => k !== i));
  }

  // ---- Transformations ----
  addTransform(): void {
    this.transforms.update((l) => [...l, { type: this.transformTypes[0], field: this.chosenFields()[0]?.id ?? '', param: '' }]);
  }
  setTransform(i: number, key: keyof Transform, v: string): void {
    this.transforms.update((l) =>
      l.map((t, k) => {
        if (k !== i) return t;
        const next = { ...t, [key]: v };
        // Le paramètre n'a pas le même sens d'un type à l'autre
        if (key === 'type') next.param = '';
        if (next.type === 'Format' && key !== 'param') next.param = this.formatsFor(next.field)[0]?.id ?? '';
        return next;
      }),
    );
  }
  removeTransform(i: number): void {
    this.transforms.update((l) => l.filter((_, k) => k !== i));
  }
  paramHint(type: string): string {
    switch (type) {
      case 'Renommage': return t('Nouveau nom');
      case 'Calcul (× valeur)': return t('Facteur (ex : 1.19)');
      case 'Filtre post-jointure': return t('Texte contenu');
      default: return t('(aucun paramètre)');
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
  readonly plural = plural;
  fmt(v: string | number | null | undefined): string {
    if (typeof v === 'number') return Number.isNaN(v) ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    return v ?? '';
  }
  private labelOf(id: string): string {
    return this.allFields().find((f) => f.id === id)?.label ?? id;
  }

  // ---- Formules ----
  // À l'écran : « [Montant TTC] - [Montant payé] ». Dans la requête : « f-montant - p-montant ».

  /** Nom d'un champ dans une formule ; précédé de sa source si deux champs portent le même nom. */
  formulaName(f: Field): string {
    const twins = this.allFields().filter((x) => x.label === f.label).length;
    return twins > 1 ? `[${f.source} · ${f.label}]` : `[${f.label}]`;
  }

  insertInFormula(i: number, name: string): void {
    if (!name) return;
    const formula = this.transforms()[i].param.trimEnd();
    this.setTransform(i, 'param', formula ? `${formula} ${name}` : name);
  }

  /** Formule pour le moteur ; null si elle est incomplète ou cite un champ inconnu. */
  private compileFormula(text: string): string | null {
    const fields = this.allFields();
    let unknown = false;
    const formula = text
      .replace(/\[([^\]]*)\]/g, (_, name: string) => {
        const found =
          fields.find((f) => this.formulaName(f) === `[${name}]`) ??
          fields.find((f) => `${f.source} · ${f.label}` === name);
        if (!found) unknown = true;
        return found?.key ?? '';
      })
      .replace(/(\d),(\d)/g, '$1.$2') // « 1,19 » → « 1.19 »
      .trim();
    if (unknown) return null;
    // Essai avec des valeurs toutes différentes, pour ne pas prendre « a / (a - b) » pour une erreur
    const sample = Object.fromEntries(fields.map((f, i) => [f.key, 3 + i * 1.7]));
    const cited = formula.match(/[A-Za-z][\w-]*/g) ?? [];
    if (cited.some((id) => !(id in sample))) return null;
    return evaluateFormula(formula, sample) === null ? null : formula;
  }

  formulaError(t: Transform): string {
    if (t.type !== 'Formule') return '';
    if (!t.param.trim()) return 'Écrivez un calcul, ou choisissez un champ dans « Insérer un champ ».';
    if (this.compileFormula(t.param) === null) {
      return 'Calcul incorrect. Exemple : [Montant TTC] - [Montant payé]';
    }
    return t.name?.trim() ? '' : 'Donnez un nom à la colonne calculée.';
  }

  private displayFormula(formula: string): string {
    return formula.replace(/[A-Za-z][\w-]*/g, (id) => {
      const field = this.allFields().find((f) => f.key === id);
      return field ? this.formulaName(field) : id;
    });
  }

  formatsFor(id: string) {
    const type = this.allFields().find((f) => f.id === id)?.type;
    return FORMATS.filter((f) => (f.date ? type === 'date' : type === 'number'));
  }

  // ---- Chargement d'une requête existante (inverse de buildQuery) ----
  private load(q: DataQuery): void {
    this.name.set(q.name);
    this.description.set(q.description);
    this.shared.set(q.shared);
    this.wasShared.set(q.shared);
    this.sources.set(q.sourceIds.flatMap((id) => CATALOG.find((c) => c.id === id)?.name ?? []));
    this.relations.set(
      q.joins.map((j) => ({
        left: wizardId(j.leftFieldId),
        right: wizardId(j.rightFieldId),
        join: labelFor(JOINS, j.type),
      })),
    );
    this.selectedFields.set(q.selectedFieldIds.map(wizardId).filter(Boolean));
    this.filters.set(
      q.conditions.map((c) => ({
        field: wizardId(c.fieldId),
        op: labelFor(OPERATORS, c.operator),
        value: c.value,
        logical: c.logical,
        parametric: c.parametric,
      })),
    );
    this.transforms.set(q.transformations.map((t) => this.loadTransform(t)));
    this.groupBy.set(q.groupByFieldIds.map(wizardId).filter(Boolean));
    this.aggFn.set(q.aggregation);
    this.aggField.set(q.aggregationFieldId ? wizardId(q.aggregationFieldId) : '');
    this.sortField.set(q.sort?.fieldId ?? '');
    this.sortDir.set(q.sort?.direction ?? 'asc');
    this.limit.set(q.rowLimit);
  }

  private loadTransform(t: QueryTransformation): Transform {
    const field = t.fieldId ? wizardId(t.fieldId) : '';
    if (t.type === 'rename') return { type: 'Renommage', field, param: t.outputLabel ?? '' };
    if (t.type === 'uppercase') return { type: 'Majuscules', field, param: '' };
    if (t.type === 'filterRows') return { type: 'Filtre post-jointure', field, param: t.value ?? '' };
    // Un calcul créé par l'assistant porte un champ et s'écrit « champ * nombre »
    const factor = t.outputLabel?.split(' × ').pop();
    if (t.type === 'calculated' && t.fieldId && factor) {
      if (t.formula === `${t.fieldId} * ${Number(factor.replace(',', '.'))}`) {
        return { type: 'Calcul (× valeur)', field, param: factor };
      }
    }
    if (t.type === 'calculated') {
      return { type: 'Formule', field, param: this.displayFormula(t.formula ?? ''), name: t.outputLabel };
    }
    return { type: 'Format', field, param: t.format ?? '' };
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
        // Un critère paramétrable peut rester vide : c'est le lecteur qui choisira
        .filter((c) => c.field && (c.value.trim() || c.parametric))
        .map((c, i) => ({
          id: `cond-${i}`,
          fieldId: fieldId(c.field),
          operator: OPERATORS[c.op],
          value: c.value.trim(),
          logical: c.logical,
          ...(c.parametric && { parametric: true }),
        })),
      transformations: this.transforms().flatMap((t, i) => this.buildTransform(t, i)),
      groupByFieldIds: this.groupBy().map(fieldId),
      aggregation: agg,
      aggregationFieldId: agg !== 'none' && this.aggField() ? fieldId(this.aggField()) : undefined,
      sort: this.sortField()
        ? { fieldId: this.sortField(), direction: this.sortDir() as 'asc' | 'desc' }
        : undefined,
      rowLimit: Math.min(LIMITS.rows, Math.max(1, this.limit() || 1000)),
    };
  }

  private buildTransform(t: Transform, i: number): QueryTransformation[] {
    const param = t.param.trim();
    const base = { id: `transform-${i}`, fieldId: fieldId(t.field) };
    if (t.type === 'Formule') {
      const formula = this.compileFormula(t.param);
      return formula && t.name?.trim()
        ? [{ id: base.id, type: 'calculated', outputLabel: t.name.trim(), formula }]
        : [];
    }
    if (!t.field) return [];
    switch (t.type) {
      case 'Format': {
        const format = this.formatsFor(t.field).find((f) => f.id === param)?.id;
        return format ? [{ ...base, type: 'format', format }] : [];
      }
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
