import { Injectable } from '@angular/core';

export interface KpiWidget {
  id: string;
  kind: 'kpi';
  title: string;
  value: string;
  trend: number | null;
  trendLabel: string;
  dataSource: string;
  col: number;
  row: number;
  width: number;
  height: number;
}

export interface DonutWidget {
  id: string;
  kind: 'donut';
  title: string;
  data: { label: string; value: number; color: string }[];
  dataSource: string;
  col: number;
  row: number;
  width: number;
  height: number;
}

export interface BarWidget {
  id: string;
  kind: 'bar';
  title: string;
  data: { label: string; value: number }[];
  maxValue: number;
  dataSource: string;
  col: number;
  row: number;
  width: number;
  height: number;
}

export interface TableWidget {
  id: string;
  kind: 'table';
  title: string;
  columns: string[];
  rows: string[][];
  recordCount: number;
  dataSource: string;
  col: number;
  row: number;
  width: number;
  height: number;
}

export interface EmptyWidget {
  id: string;
  kind: 'empty';
  title: string;
  dataSource: string;
  col: number;
  row: number;
  width: number;
  height: number;
}

export type DashboardWidget = KpiWidget | DonutWidget | BarWidget | TableWidget | EmptyWidget;

export interface FilterDef {
  id: string;
  label: string;
  type: 'select' | 'multiselect';
  options: string[];
  value: string | string[];
}

export interface DashboardConfig {
  id: string;
  name: string;
  status: string;
  filters: FilterDef[];
  widgets: DashboardWidget[];
}

@Injectable({ providedIn: 'root' })
export class DashboardDataService {
  private readonly STORAGE_KEY = 'cockpitng.dashboards.v2';

  private dashboards: Record<string, DashboardConfig> = {
    '1': {
      id: '1',
      name: 'Tableau de bord RH',
      status: 'Brouillon',
      filters: [],
      widgets: [
        {
          id: 'w1',
          kind: 'kpi',
          title: 'Effectif total',
          value: '60',
          trend: 8.4,
          trendLabel: 'vs période préc.',
          dataSource: 'CA & encaissements par client · 3 sources · 2 transformations',
          col: 1, row: 1, width: 6, height: 4,
        },
      ],
    },
    '2': {
      id: '2',
      name: 'Suivi de trésorerie',
      status: '',
      filters: [
        {
          id: 'periode',
          label: 'Période',
          type: 'select',
          options: ['Exercice N', 'Exercice N-1', 'Trimestre en cours'],
          value: 'Exercice N',
        },
        {
          id: 'entite',
          label: 'Entité',
          type: 'select',
          options: ['Toutes', 'Siège', 'Filiale Nord', 'Filiale Sud'],
          value: 'Toutes',
        },
        {
          id: 'statut',
          label: 'Statut',
          type: 'multiselect',
          options: ['Validée', 'En attente', 'Annulée'],
          value: ['En attente'],
        },
      ],
      widgets: [
        {
          id: 'w1',
          kind: 'empty',
          title: 'Chiffre d\'affaires (mois)',
          dataSource: 'Chiffre d\'affaires mensuel par client · 1 source',
          col: 1, row: 1, width: 3, height: 3,
        },
        {
          id: 'w2',
          kind: 'kpi',
          title: 'Taux de recouvrement',
          value: '76,8 %',
          trend: 8.4,
          trendLabel: 'vs période préc.',
          dataSource: 'Encours clients · 1 source',
          col: 4, row: 1, width: 3, height: 3,
        },
        {
          id: 'w3',
          kind: 'empty',
          title: "Atteinte de l'objectif",
          dataSource: 'Chiffre d\'affaires mensuel par client · 1 source',
          col: 7, row: 1, width: 3, height: 3,
        },
        {
          id: 'w4',
          kind: 'kpi',
          title: 'Encours total',
          value: '155 300 TND',
          trend: 8.4,
          trendLabel: 'vs période préc.',
          dataSource: 'Encours clients · 1 source',
          col: 10, row: 1, width: 3, height: 3,
        },
        {
          id: 'w5',
          kind: 'empty',
          title: 'Évolution du CA mensuel',
          dataSource: 'Chiffre d\'affaires mensuel par client · 1 source',
          col: 1, row: 4, width: 7, height: 5,
        },
        {
          id: 'w6',
          kind: 'donut',
          title: 'Répartition CA par secteur',
          data: [
            { label: 'Commerce', value: 40, color: '#2563eb' },
            { label: 'Services', value: 25, color: '#16a34a' },
            { label: 'Industrie', value: 19, color: '#f59e0b' },
            { label: 'BTP', value: 16, color: '#8b5cf6' },
          ],
          dataSource: 'Répartition CA par secteur · 1 source',
          col: 8, row: 4, width: 5, height: 5,
        },
        {
          id: 'w7',
          kind: 'bar',
          title: 'Encours par client',
          data: [
            { label: 'STE Medina', value: 58000 },
            { label: 'Groupe Sahel', value: 50000 },
            { label: 'Nabeul Trade', value: 38000 },
            { label: 'Sfax Import', value: 30000 },
            { label: 'Djerba Co', value: 22000 },
          ],
          maxValue: 60000,
          dataSource: 'Encours clients · 1 source',
          col: 1, row: 9, width: 6, height: 6,
        },
        {
          id: 'w8',
          kind: 'table',
          title: 'Détail des encours',
          columns: ['Raison sociale', 'Région', 'Encours'],
          rows: [
            ['STE Medina', 'Tunis', '58 000 TND'],
            ['Groupe Sahel', 'Sousse', '50 000 TND'],
            ['Nabeul Trade', 'Nabeul', '38 000 TND'],
            ['Sfax Import', 'Sfax', '30 000 TND'],
            ['Djerba Co', 'Djerba', '22 000 TND'],
          ],
          recordCount: 5,
          dataSource: 'Encours clients · 1 source',
          col: 7, row: 9, width: 6, height: 6,
        },
      ],
    },
    '3': {
      id: '3',
      name: 'Suivi des ventes',
      status: '',
      filters: [
        {
          id: 'periode',
          label: 'Période',
          type: 'select',
          options: ['Trimestre en cours', 'Mois en cours', 'Année en cours'],
          value: 'Trimestre en cours',
        },
      ],
      widgets: [
        {
          id: 'w1',
          kind: 'kpi',
          title: 'CA cumulé',
          value: '198 000 TND',
          trend: 8.4,
          trendLabel: 'vs période préc.',
          dataSource: 'Chiffre d\'affaires mensuel par client · 1 source',
          col: 1, row: 1, width: 4, height: 3,
        },
        {
          id: 'w2',
          kind: 'bar',
          title: 'CA par mois',
          data: [{ label: 'Juil', value: 198000 }],
          maxValue: 300000,
          dataSource: 'Chiffre d\'affaires mensuel par client · 1 source',
          col: 1, row: 4, width: 6, height: 6,
        },
        {
          id: 'w3',
          kind: 'donut',
          title: 'Répartition par secteur',
          data: [
            { label: 'Commerce', value: 40, color: '#2563eb' },
            { label: 'Services', value: 25, color: '#16a34a' },
            { label: 'Industrie', value: 19, color: '#f59e0b' },
            { label: 'BTP', value: 16, color: '#8b5cf6' },
          ],
          dataSource: 'Répartition CA par secteur · 1 source',
          col: 7, row: 1, width: 6, height: 9,
        },
      ],
    },
    '4': {
      id: '4',
      name: 'Activité cabinet dentaire',
      status: '',
      filters: [
        {
          id: 'praticien',
          label: 'Praticien',
          type: 'select',
          options: ['Tous', 'Dr. Ben Ali', 'Dr. Trabelsi', 'Dr. Gharbi', 'Dr. Mansour'],
          value: 'Tous',
        },
      ],
      widgets: [
        {
          id: 'w1',
          kind: 'kpi',
          title: 'RDV du jour',
          value: '40',
          trend: 8.4,
          trendLabel: 'vs période préc.',
          dataSource: 'Activité par praticien · 1 source',
          col: 1, row: 1, width: 4, height: 3,
        },
        {
          id: 'w2',
          kind: 'bar',
          title: 'CA par praticien',
          data: [
            { label: 'Dr. Ben Ali', value: 68000 },
            { label: 'Dr. Trabelsi', value: 52000 },
            { label: 'Dr. Gharbi', value: 46000 },
            { label: 'Dr. Mansour', value: 30000 },
          ],
          maxValue: 80000,
          dataSource: 'Activité par praticien · 1 source',
          col: 5, row: 1, width: 8, height: 6,
        },
        {
          id: 'w3',
          kind: 'table',
          title: 'Détail activité',
          columns: ['Praticien', 'Montant'],
          rows: [
            ['Dr. Ben Ali', '68 000 TND'],
            ['Dr. Trabelsi', '52 000 TND'],
            ['Dr. Gharbi', '46 000 TND'],
            ['Dr. Mansour', '30 000 TND'],
          ],
          recordCount: 4,
          dataSource: 'Activité par praticien · 1 source',
          col: 1, row: 7, width: 12, height: 6,
        },
      ],
    },
  };

  constructor() {
    this.load();
  }

  /** Recharge les modifications enregistrées par l'utilisateur (widgets + statut). */
  private load(): void {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Record<string, { widgets: DashboardWidget[]; status: string }>;
      for (const id of Object.keys(saved)) {
        const d = this.dashboards[id];
        if (d && saved[id]) {
          d.widgets = saved[id].widgets;
          d.status = saved[id].status;
        }
      }
    } catch {
      /* stockage indisponible ou corrompu : on garde les données par défaut */
    }
  }

  private persist(): void {
    try {
      const out: Record<string, { widgets: DashboardWidget[]; status: string }> = {};
      for (const id of Object.keys(this.dashboards)) {
        out[id] = { widgets: this.dashboards[id].widgets, status: this.dashboards[id].status };
      }
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(out));
    } catch {
      /* ignore */
    }
  }

  getDashboard(id: string): DashboardConfig | undefined {
    return this.dashboards[id];
  }

  updateDashboardWidgets(id: string, widgets: DashboardWidget[]): void {
    if (this.dashboards[id]) {
      this.dashboards[id].widgets = widgets;
      this.persist();
    }
  }

  updateDashboardStatus(id: string, status: string): void {
    if (this.dashboards[id]) {
      this.dashboards[id].status = status;
      this.persist();
    }
  }
}