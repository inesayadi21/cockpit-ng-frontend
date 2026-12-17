import { t } from './i18n';
import { Injectable, signal } from '@angular/core';
import { account, get, initial, online, problem, reload, send, ServerDashboard } from './api';
import { audit } from './audit-log';
import { LIMITS } from './limits';
import { FilterOperator, RuntimeFilter } from '../models/query';
import { TimeUnit } from './query-engine';

/** Icônes proposées pour un indicateur ; elles doivent être déclarées dans app.config.ts. */
export const KPI_ICONS = [
  { id: 'wallet', label: 'Portefeuille' },
  { id: 'trending-up', label: 'Progression' },
  { id: 'users', label: 'Personnes' },
  { id: 'calendar-days', label: 'Calendrier' },
  { id: 'percent', label: 'Pourcentage' },
  { id: 'shopping-cart', label: 'Panier' },
  { id: 'stethoscope', label: 'Santé' },
  { id: 'file-text', label: 'Document' },
];

export type WidgetKind =
  | 'kpi' | 'bar' | 'stacked' | 'line' | 'pie' | 'donut' | 'heatmap' | 'gauge' | 'table' | 'text';

/** Règle de couleur d'un tableau : « si la colonne … alors la cellule est verte/orange/rouge » */
export interface CellRule {
  columnId: string;
  operator: FilterOperator;
  value: string;
  level: 'good' | 'warn' | 'bad';
  /** Cellule colorée (par défaut), simple icône, ou texte en gras */
  look?: 'color' | 'icon' | 'bold';
}

export interface WidgetOptions {
  color?: string;
  showTitle?: boolean;
  showFooter?: boolean;
  showTrend?: boolean;
  showLegend?: boolean;
  showValues?: boolean;
  allowRawData?: boolean;
  allowExport?: boolean;
  /** Seuils de couleur (KPI, jauge). Vert < orange signifie « plus c'est petit, mieux c'est ». */
  goodAt?: number;
  warnAt?: number;
  /** Barres : automatique si absent (horizontal au-delà de 8 catégories) */
  orientation?: 'vertical' | 'horizontal';
  /** Barres empilées ramenées à 100 % */
  percent?: boolean;
  /** Courbes et barres : plusieurs séries, par deuxième catégorie ou par champ numérique */
  series?: 'category' | 'measures';
  /** Finesse de l'axe du temps, si la requête contient une date */
  timeUnit?: TimeUnit;
  /** KPI : texte sous la valeur et icône */
  subtitle?: string;
  icon?: string;
  /** Jauge : valeur de départ (0 par défaut) */
  min?: number;
  /** Anneau : texte au centre, à la place du total */
  centerText?: string;
  /** Carte de chaleur : une couleur, ou du froid au chaud */
  palette?: 'single' | 'coldhot';
  textSize?: 'small' | 'normal' | 'large';
  textAlign?: 'start' | 'center' | 'end';
  /** Encadré du widget */
  frame?: 'card' | 'border' | 'none';
  background?: string;
  showPoints?: boolean;
  showArea?: boolean;
  /** Anneau : total au centre */
  showTotal?: boolean;
  /** Tableau : ligne de totaux et règles de couleur */
  showTotals?: boolean;
  rules?: CellRule[];
  /** Tableau : colonne qui regroupe les lignes, avec un sous-total par groupe */
  subtotalBy?: string;
  /** Tableau : boutons au bout de chaque ligne */
  detailButton?: boolean;
  openButton?: boolean;
  /** KPI : la variation se mesure par rapport au mois précédent ou à l'objectif */
  trendRef?: 'previous' | 'target';
  gaugeShape?: 'arc' | 'linear';
  legendPosition?: 'bottom' | 'top';
  /** Rafraîchissement propre au widget, en secondes (0 = jamais) ; absent = celui du tableau de bord */
  refreshSeconds?: number;
}

/** Un widget ne contient aucune donnée : il désigne une requête, exécutée à l'affichage. */
export interface DashboardWidget {
  id: string;
  kind: WidgetKind;
  title: string;
  description?: string;
  queryId?: string;
  /** amount : somme ; percent : somme ÷ objectif ; integer : nombre d'enregistrements */
  kpiFormat?: 'amount' | 'percent' | 'integer';
  /** Objectif (jauge et KPI en pourcentage) */
  target?: number;
  text?: string;
  /** Filtres propres au widget, prioritaires sur les filtres globaux */
  filters?: RuntimeFilter[];
  /** Tableau de bord ouvert au clic */
  navigateTo?: string;
  /** Tableau : champ de la ligne cliquée transmis au tableau de bord ouvert */
  contextFieldId?: string;
  options?: WidgetOptions;
  col: number;
  row: number;
  width: number;
  height: number;
}

export type FilterType = 'select' | 'multiselect' | 'period' | 'date' | 'daterange' | 'range' | 'text';
/** Plage de dates ou de nombres : « début,fin » */
export type FilterValue = string | string[];

export interface FilterDef {
  id: string;
  label: string;
  type: FilterType;
  options: string[];
  value: FilterValue;
  /** Champ de données visé ; sans lui, le filtre n'agit sur aucun widget */
  fieldId?: string;
  /** Correspondance option affichée → valeur(s) des données, ou [début, fin] pour une période */
  valueMap?: Record<string, string | string[]>;
  /** Widgets que ce filtre ne touche pas */
  excludedWidgets?: string[];
  /** Réservé aux éditeurs : appliqué, mais absent de la barre de filtres */
  hidden?: boolean;
}

export type Density = 'compact' | 'normal' | 'airy';

export interface DashboardConfig {
  id: string;
  name: string;
  status: string;
  filters: FilterDef[];
  widgets: DashboardWidget[];
  columns: number;
  density: Density;
  /** Rafraîchissement automatique en secondes (0 = désactivé) */
  refreshSeconds: number;
}

/** Ancienne version d'un tableau de bord, gardée à chaque enregistrement */
export interface DashboardVersion {
  savedAt: string;
  config: DashboardConfig;
}
const MAX_VERSIONS = 10;

export const ACCESS_LABELS: Record<string, string> = {
  private: 'Privé',
  designated: 'Utilisateurs désignés',
  group: 'Groupe',
  organization: 'Organisation',
};

export const REFRESH_OPTIONS = [
  { label: 'Désactivé', seconds: 0 },
  { label: '5 secondes', seconds: 5 },
  { label: '10 secondes', seconds: 10 },
  { label: '30 secondes', seconds: 30 },
  { label: '1 minute', seconds: 60 },
  { label: '5 minutes', seconds: 300 },
  { label: '15 minutes', seconds: 900 },
  { label: '30 minutes', seconds: 1800 },
  { label: '1 heure', seconds: 3600 },
];

export interface SharedPerson {
  name: string;
  role: 'Lecture' | 'Edition';
}

/** Informations de la carte affichée dans la liste de l'accueil. */
export interface DashboardMeta {
  id: string;
  name: string;
  description: string;
  access: string;
  updatedAt: string;
  createdAt: string;
  owner: string;
  tags: string[];
  /** Dossier choisi par l'utilisateur ; absent = non classé */
  folder?: string;
  favorite: boolean;
  archived: boolean;
  /** Partagé avec moi par quelqu'un d'autre (à ne pas confondre avec `access`) */
  shared: boolean;
  color: string;
  /** Personnes et groupes ayant accès */
  people?: SharedPerson[];
  /** Nombre d'ouvertures en consultation, pour le tri par popularité */
  views?: number;
  /** Mon droit, donné par le serveur ; absent sans serveur (tout est à moi) */
  right?: 'read' | 'edit' | 'owner';
  /** Numéro donné par le serveur : il refuse d'écraser une version plus récente */
  version?: number;
}

/** Carte prête à afficher : méta + nombre de widgets + libellé de date. */
export interface DashboardSummary extends DashboardMeta {
  status?: string;
  widgets: number;
  updated: string;
}

function relativeLabel(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return t('à l’instant');
  if (minutes < 60) return t('il y a {0} min', minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('il y a {0} h', hours);
  return t('il y a {0} j', Math.floor(hours / 24));
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

@Injectable({ providedIn: 'root' })
export class DashboardDataService {
  private readonly STORAGE_KEY = 'cockpitng.dashboards.v4';

  private dashboards: Record<string, DashboardConfig> = {
    '1': {
      id: '1', name: 'Tableau de bord RH', status: 'Brouillon',
      columns: 12, density: 'compact', refreshSeconds: 0,
      filters: [],
      widgets: [
        { id: 'w1', kind: 'kpi', title: 'Effectif total', queryId: 'q-encours', kpiFormat: 'integer', col: 1, row: 1, width: 3, height: 3 },
      ],
    },
    '2': {
      id: '2', name: 'Suivi de trésorerie', status: 'Publié',
      columns: 12, density: 'compact', refreshSeconds: 60,
      filters: [
        {
          id: 'periode', label: 'Période', type: 'select', fieldId: 'f-date',
          options: ['Mois en cours', 'Trimestre précédent', 'Exercice N', 'Exercice N-1'],
          valueMap: {
            'Mois en cours': ['2026-07-01', '2026-07-31'],
            'Trimestre précédent': ['2026-04-01', '2026-06-30'],
            'Exercice N': ['2026-01-01', '2026-12-31'],
            'Exercice N-1': ['2025-01-01', '2025-12-31'],
          },
          value: 'Exercice N',
        },
        {
          id: 'entite', label: 'Entité', type: 'select', fieldId: 'c-region',
          options: ['Toutes', 'Siège Tunis', 'Agence Sousse', 'Agence Sfax'],
          valueMap: { 'Siège Tunis': 'Tunis', 'Agence Sousse': 'Sousse', 'Agence Sfax': 'Sfax' },
          value: 'Toutes',
        },
        {
          id: 'statut', label: 'Statut', type: 'multiselect', fieldId: 'f-statut',
          options: ['Validée', 'En attente', 'Annulée'],
          value: ['Validée'],
        },
      ],
      widgets: [
        { id: 'w1', kind: 'kpi', title: "Chiffre d'affaires (mois)", queryId: 'q-ca-mensuel', kpiFormat: 'amount', col: 1, row: 1, width: 3, height: 3 },
        { id: 'w2', kind: 'kpi', title: 'Taux de recouvrement', queryId: 'q-encours', kpiFormat: 'percent', target: 200000, col: 4, row: 1, width: 3, height: 3 },
        { id: 'w3', kind: 'gauge', title: "Atteinte de l'objectif", queryId: 'q-ca-mensuel', target: 1770000, col: 7, row: 1, width: 3, height: 3 },
        { id: 'w4', kind: 'kpi', title: 'Encours total', queryId: 'q-encours', kpiFormat: 'amount', col: 10, row: 1, width: 3, height: 3 },
        { id: 'w5', kind: 'line', title: 'Évolution du CA mensuel', queryId: 'q-ca-mensuel', col: 1, row: 4, width: 8, height: 5 },
        { id: 'w6', kind: 'donut', title: 'Répartition CA par secteur', queryId: 'q-repartition', col: 9, row: 4, width: 4, height: 5 },
        { id: 'w7', kind: 'bar', title: 'Encours par client', queryId: 'q-encours', col: 1, row: 9, width: 5, height: 6 },
        { id: 'w8', kind: 'table', title: 'Détail des encours', queryId: 'q-encours', col: 6, row: 9, width: 7, height: 6 },
      ],
    },
    '3': {
      id: '3', name: 'Suivi des ventes', status: 'Publié',
      columns: 12, density: 'normal', refreshSeconds: 300,
      filters: [
        {
          id: 'periode', label: 'Période', type: 'select', fieldId: 'f-date',
          options: ['Mois en cours', 'Trimestre en cours', 'Année'],
          valueMap: {
            'Mois en cours': ['2026-07-01', '2026-07-31'],
            'Trimestre en cours': ['2026-07-01', '2026-09-30'],
            'Année': ['2026-01-01', '2026-12-31'],
          },
          value: 'Trimestre en cours',
        },
      ],
      widgets: [
        { id: 'w1', kind: 'kpi', title: 'CA cumulé', queryId: 'q-ca-mensuel', kpiFormat: 'amount', col: 1, row: 1, width: 4, height: 3 },
        { id: 'w2', kind: 'bar', title: 'CA par mois', queryId: 'q-ca-mensuel', col: 1, row: 4, width: 8, height: 6 },
        { id: 'w3', kind: 'pie', title: 'Répartition par secteur', queryId: 'q-repartition', col: 9, row: 1, width: 4, height: 9 },
      ],
    },
    '4': {
      id: '4', name: 'Activité cabinet dentaire', status: 'Publié',
      columns: 12, density: 'compact', refreshSeconds: 30,
      filters: [
        {
          id: 'praticien', label: 'Praticien', type: 'select', fieldId: 'r-praticien',
          options: ['Tous', 'Dr. Ben Ali', 'Dr. Trabelsi', 'Dr. Gharbi', 'Dr. Mansour'],
          value: 'Tous',
        },
      ],
      widgets: [
        { id: 'w1', kind: 'kpi', title: 'RDV du jour', queryId: 'q-activite-praticien', kpiFormat: 'integer', col: 1, row: 1, width: 3, height: 3 },
        { id: 'w2', kind: 'bar', title: 'CA par praticien', queryId: 'q-activite-praticien', col: 4, row: 1, width: 9, height: 6 },
        { id: 'w3', kind: 'table', title: 'Détail activité', queryId: 'q-activite-praticien', col: 1, row: 7, width: 12, height: 6 },
      ],
    },
  };

  private metas: DashboardMeta[] = [
    {
      id: '1', name: 'Tableau de bord RH', description: 'Effectifs, absences et masse salariale.',
      access: 'Privé', updatedAt: daysAgo(7), createdAt: daysAgo(19), owner: 'Vous', tags: ['RH'],
      favorite: false, archived: false, shared: false, color: '#7c3aed',
    },
    {
      id: '2', name: 'Suivi de trésorerie', description: 'Vue consolidée du CA, des encours et du recouvrement.',
      access: 'Organisation', updatedAt: daysAgo(8), createdAt: daysAgo(49), owner: 'Vous', tags: ['Finance', 'Trésorerie'],
      favorite: true, archived: false, shared: false, color: '#2563eb',
    },
    {
      id: '3', name: 'Suivi des ventes', description: 'Performance commerciale par région et par secteur.',
      access: 'Groupe', updatedAt: daysAgo(11), createdAt: daysAgo(40), owner: 'Vous', tags: ['Ventes'],
      favorite: false, archived: false, shared: false, color: '#16a34a',
    },
    {
      id: '4', name: 'Activité cabinet dentaire', description: "Activité des praticiens et chiffre d'affaires HealthPilot.",
      access: 'Utilisateurs désignés', updatedAt: daysAgo(9), createdAt: daysAgo(61), owner: 'Dr. Trabelsi', tags: ['Santé'],
      favorite: true, archived: false, shared: true, color: '#d97706',
    },
  ];

  /** Modèles de départ proposés à la création → tableau de bord de démonstration copié. */
  private readonly templates: Record<string, DashboardConfig> = {
    treasury: structuredClone(this.dashboards['2']),
    sales: structuredClone(this.dashboards['3']),
    hr: structuredClone(this.dashboards['1']),
  };

  /** Cartes de la liste d'accueil (tableau stable, reconstruit à chaque modification). */
  summaries: DashboardSummary[] = [];

  constructor() {
    this.load();
    this.refresh();
  }

  // ---------- Stockage ----------

  private load(): void {
    if (online) return this.receive(initial.dashboards);
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        configs?: Record<string, DashboardConfig>;
        metas?: DashboardMeta[];
      };
      if (saved.configs && Array.isArray(saved.metas)) {
        this.dashboards = saved.configs;
        this.metas = saved.metas;
      }
    } catch {
      /* stockage indisponible ou corrompu : on garde les données par défaut */
    }
  }

  private receive(list: ServerDashboard[]): void {
    this.metas = list.map((d) => ({ ...d.meta, folder: d.meta.folder ?? undefined, people: d.meta.people ?? undefined }));
    this.dashboards = Object.fromEntries(list.map((d) => [d.meta.id, d.config]));
  }

  /** Va chercher ce que les autres ont changé ou partagé entre-temps. Sans serveur, ne fait rien. */
  async sync(): Promise<void> {
    const fresh = online && (await reload());
    if (!fresh) return;
    this.receive(fresh);
    this.refresh();
  }

  canEdit(id: string): boolean {
    return (this.metas.find((m) => m.id === id)?.right ?? 'owner') !== 'read';
  }

  /** Partager, archiver et supprimer sont réservés au propriétaire. */
  isOwner(id: string): boolean {
    return (this.metas.find((m) => m.id === id)?.right ?? 'owner') === 'owner';
  }

  private sendNew(id: string): void {
    const { description, color, tags } = this.metas.find((m) => m.id === id)!;
    const config = this.dashboards[id];
    if (online) send('POST', '/dashboards', () => ({ id, description, color, tags, config }));
  }

  private sendPreference(m: DashboardMeta): void {
    const { favorite, folder } = m;
    if (online) send('PUT', `/dashboards/${m.id}/preference`, () => ({ favorite, folder }));
  }

  private persist(): void {
    if (online) return; // le serveur garde tout ; rien ne doit rester sur un ordinateur partagé
    try {
      localStorage.setItem(
        this.STORAGE_KEY,
        JSON.stringify({ configs: this.dashboards, metas: this.metas })
      );
    } catch {
      /* ignore */
    }
  }

  private commit(): void {
    this.persist();
    this.refresh();
  }

  private touch(id: string): void {
    const m = this.metas.find((x) => x.id === id);
    if (m) m.updatedAt = new Date().toISOString();
  }

  /** Reconstruit les cartes de l'accueil (nombre de widgets, statut, date relative). */
  refresh(): void {
    this.summaries = this.metas.map((m) => {
      const config = this.dashboards[m.id];
      return {
        ...m,
        status: config?.status === 'Brouillon' ? 'Brouillon' : undefined,
        widgets: config ? config.widgets.length : 0,
        updated: relativeLabel(m.updatedAt),
      };
    });
  }

  // ---------- Lecture ----------

  getDashboard(id: string): DashboardConfig | undefined {
    return this.dashboards[id];
  }

  // ---------- Création, duplication, suppression ----------

  createDashboard(input: {
    name?: string;
    description?: string;
    color?: string;
    template?: string;
    tags?: string[];
    /** Contenu importé ; l'emporte sur le modèle */
    content?: Omit<DashboardConfig, 'id' | 'name' | 'status'>;
  }): DashboardSummary {
    const id = 'd-' + crypto.randomUUID();
    const name = input.name?.trim() || t('Nouveau tableau de bord');
    const model = input.content ?? this.templates[input.template ?? ''];
    const base: Omit<DashboardConfig, 'id' | 'name' | 'status'> = model
      ? structuredClone(model)
      : { columns: 12, density: 'compact', refreshSeconds: 0, filters: [], widgets: [] };
    this.dashboards[id] = { ...base, id, name, status: 'Brouillon' };
    this.metas.unshift({
      id,
      name,
      description: input.description?.trim() ?? '',
      access: 'Privé',
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      owner: 'Vous',
      tags: input.tags ?? [],
      favorite: false,
      archived: false,
      shared: false,
      color: input.color || '#2563eb',
      ...(online && { right: 'owner' as const, version: 1 }),
    });
    this.sendNew(id);
    audit('Création de tableau de bord', name);
    this.commit();
    return this.summaries.find((s) => s.id === id)!;
  }

  duplicateDashboard(id: string): void {
    const src = this.dashboards[id];
    const meta = this.metas.find((m) => m.id === id);
    if (!src || !meta) return;

    const copyId = 'd-' + crypto.randomUUID();
    const copy: DashboardConfig = JSON.parse(JSON.stringify(src));
    copy.id = copyId;
    copy.name = src.name + ' ' + t('(copie)');
    copy.status = 'Brouillon';
    this.dashboards[copyId] = copy;
    this.metas.unshift({
      ...meta,
      id: copyId,
      name: copy.name,
      access: 'Privé',
      owner: 'Vous',
      shared: false,
      favorite: false,
      archived: false,
      people: undefined, // une copie est personnelle : elle n'hérite pas des accès
      views: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...(online && { right: 'owner' as const, version: 1 }),
    });
    this.sendNew(copyId);
    if (meta.folder) this.sendPreference(this.metas[0]);
    audit('Création de tableau de bord', copy.name);
    this.commit();
  }

  deleteDashboard(id: string): void {
    this.clearDraft(id);
    localStorage.removeItem(this.versionsKey(id));
    if (this.dashboards[id]) audit('Suppression de tableau de bord', this.dashboards[id].name);
    delete this.dashboards[id];
    this.metas = this.metas.filter((m) => m.id !== id);
    if (online) send('DELETE', '/dashboards/' + id);
    this.commit();
  }

  // ---------- Modifications ----------

  toggleFavorite(id: string): void {
    const m = this.metas.find((x) => x.id === id);
    if (!m) return;
    m.favorite = !m.favorite;
    this.sendPreference(m);
    this.commit();
  }

  toggleArchive(id: string): void {
    const m = this.metas.find((x) => x.id === id);
    if (!m) return;
    m.archived = !m.archived;
    const archived = m.archived;
    if (online) send('PUT', `/dashboards/${id}/archive`, () => ({ archived }));
    this.commit();
  }

  /** Range un tableau de bord dans un dossier ; un nom vide le sort de son dossier. */
  moveToFolder(id: string, folder: string): void {
    const m = this.metas.find((x) => x.id === id);
    if (!m) return;
    m.folder = folder.trim() || undefined;
    this.sendPreference(m);
    this.commit();
  }

  /** Vrai si l'utilisateur a atteint son nombre maximum de tableaux de bord personnels. */
  isFull(): boolean {
    return this.metas.filter((m) => !m.shared).length >= LIMITS.dashboards;
  }

  countView(id: string): void {
    const m = this.metas.find((x) => x.id === id);
    if (!m) return;
    m.views = (m.views ?? 0) + 1;
    if (online) send('POST', `/dashboards/${id}/views`);
    this.commit();
  }

  updateAccess(id: string, access: string, people: SharedPerson[]): void {
    const m = this.metas.find((x) => x.id === id);
    if (!m) return;
    m.access = access;
    m.people = access === 'Privé' ? [] : people;
    const list = m.people;
    if (online) send('PUT', `/dashboards/${id}/access`, () => ({ access, people: list }));
    const who = m.people.map((p) => `${p.name} (${t(p.role === 'Edition' ? 'Édition' : 'Lecture')})`);
    audit('Partage du tableau de bord', [m.name, t(access), ...who].join(' · '));
    this.touch(id);
    this.commit();
  }

  // ---------- Sauvegarde automatique ----------
  // Rangée à part : un tableau publié ne doit pas changer pour ses lecteurs tant que
  // l'auteur n'a pas cliqué sur « Enregistrer ».

  saveDraft(config: DashboardConfig): Date | null {
    const savedAt = new Date();
    try {
      localStorage.setItem(this.draftKey(config.id), JSON.stringify({ savedAt, config }));
      return savedAt;
    } catch {
      return null; // stockage plein ou indisponible
    }
  }

  /** Travail non enregistré. Enregistrer efface le brouillon : s'il existe, il est plus récent. */
  getDraft(id: string): { savedAt: Date; config: DashboardConfig } | null {
    try {
      const draft = JSON.parse(localStorage.getItem(this.draftKey(id)) ?? 'null');
      if (!Array.isArray(draft?.config?.widgets)) return null;
      return { savedAt: new Date(draft.savedAt), config: draft.config };
    } catch {
      return null;
    }
  }

  clearDraft(id: string): void {
    localStorage.removeItem(this.draftKey(id));
  }

  private draftKey(id: string): string {
    const user = account()?.id; // deux personnes peuvent utiliser le même ordinateur
    return 'cockpitng.draft.v1.' + (user ? user + '.' : '') + id;
  }

  // ---------- Versions ----------

  private versionsKey(id: string): string {
    return 'cockpitng.versions.v1.' + id;
  }

  /** Versions remplacées par un enregistrement, de la plus récente à la plus ancienne. */
  getVersions(id: string): DashboardVersion[] {
    if (online) return this.serverVersions()[id] ?? [];
    try {
      const list = JSON.parse(localStorage.getItem(this.versionsKey(id)) ?? '[]');
      return Array.isArray(list) ? list.filter((v) => Array.isArray(v?.config?.widgets)) : [];
    } catch {
      return [];
    }
  }

  private serverVersions = signal<Record<string, DashboardVersion[]>>({});

  async loadVersions(id: string): Promise<void> {
    if (!online) return;
    try {
      const list = await get<DashboardVersion[]>(`/dashboards/${id}/versions`);
      this.serverVersions.update((all) => ({ ...all, [id]: list }));
    } catch {
      problem.set('Les versions n’ont pas pu être chargées.');
    }
  }

  private keepVersion(id: string): void {
    if (online) return; // le serveur s'en charge
    const savedAt = this.metas.find((m) => m.id === id)?.updatedAt ?? new Date().toISOString();
    const list = [{ savedAt, config: this.dashboards[id] }, ...this.getVersions(id)].slice(0, MAX_VERSIONS);
    try {
      localStorage.setItem(this.versionsKey(id), JSON.stringify(list));
    } catch {
      /* stockage plein : l'enregistrement compte plus que l'historique */
    }
  }

  /** Enregistre le travail de l'éditeur (nom, statut, widgets, filtres, réglages). */
  saveDashboard(config: DashboardConfig): void {
    this.clearDraft(config.id);
    const previous = this.dashboards[config.id];
    if (!previous) return;
    // Publier sans rien changer d'autre ne crée pas de version
    const content = (c: DashboardConfig) => JSON.stringify({ ...c, status: '' });
    if (content(previous) !== content(config)) this.keepVersion(config.id);
    this.dashboards[config.id] = structuredClone(config);
    const m = this.metas.find((x) => x.id === config.id);
    if (m) m.name = config.name;
    if (online) this.sendSave(structuredClone(config));
    const published = previous.status !== config.status && config.status === 'Publié';
    audit(published ? 'Publication de tableau de bord' : 'Modification de tableau de bord', config.name);
    this.touch(config.id);
    this.commit();
  }

  private async sendSave(config: DashboardConfig): Promise<void> {
    const meta = () => this.metas.find((x) => x.id === config.id);
    const saved = await send<{ version: number }>('PUT', '/dashboards/' + config.id, () => ({ config, version: meta()?.version ?? 0 }));
    const m = meta();
    if (saved && m) m.version = saved.version;
    // Refusé ou serveur en panne : le travail redevient un brouillon, proposé à la prochaine ouverture
    if (!saved) this.saveDraft(config);
  }

  /** Tableaux de bord et widgets qui utilisent une requête. */
  usagesOf(queryId: string): { id: string; name: string; widgets: string[] }[] {
    return Object.values(this.dashboards)
      .map((d) => ({
        id: d.id,
        name: d.name,
        widgets: d.widgets.filter((w) => w.queryId === queryId).map((w) => w.title),
      }))
      .filter((d) => d.widgets.length);
  }
}
