import { Component, ElementRef, HostListener, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import {
  DashboardDataService,
  DashboardWidget,
  DonutWidget,
} from '../../services/dashboard-data';

interface WidgetType {
  icon: string;
  name: string;
  desc: string;
}

type DragMode = 'move' | 'resize' | 'resize-x' | 'resize-y' | null;

@Component({
  selector: 'app-dashboard-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './dashboard-editor.html',
  styleUrl: './dashboard-editor.css',
})
export class DashboardEditor {
  @ViewChild('canvasGrid') canvasGridRef!: ElementRef<HTMLDivElement>;

  dashboardId: string | null = null;
  dashboardName: string = 'Nouveau tableau de bord';
  status: string = 'Brouillon';

  readonly GRID_COLUMNS = 12;
  readonly ROW_HEIGHT = 40;
  readonly ROW_GAP = 8;

  widgetTypes: WidgetType[] = [
    { icon: 'gauge', name: 'Indicateur (KPI)', desc: 'Valeur unique avec tendance.' },
    { icon: 'bar-chart-3', name: 'Graphique en barres', desc: 'Comparaison entre catégories.' },
    { icon: 'layers', name: 'Barres empilées', desc: "Composition d'un total." },
    { icon: 'line-chart', name: 'Graphique en courbes', desc: 'Évolution dans le temps.' },
    { icon: 'pie-chart', name: 'Graphique circulaire', desc: 'Répartition proportionnelle.' },
    { icon: 'circle', name: 'Graphique en anneau', desc: 'Répartition + valeur centrale.' },
    { icon: 'flame', name: 'Carte de chaleur', desc: 'Intensité sur une grille.' },
    { icon: 'target', name: 'Jauge', desc: "Atteinte d'un objectif." },
    { icon: 'table', name: 'Tableau de données', desc: 'Données tabulaires détaillées.' },
    { icon: 'file-text', name: 'Texte / Remarque', desc: 'Contenu textuel libre.' },
  ];

  // Correspondance icône du catalogue -> type réel de widget
  private kindMap: Record<string, DashboardWidget['kind']> = {
    'gauge': 'kpi',
    'bar-chart-3': 'bar',
    'pie-chart': 'donut',
    'circle': 'donut',
    'table': 'table',
  };

  dataSourceOptions: string[] = [
    '— Aucune —',
    "Chiffre d'affaires mensuel par client · 1 source",
    'Encours clients · 1 source',
    'Répartition CA par secteur · 1 source',
    'Activité par praticien · 1 source',
    'CA & encaissements par client · 3 sources · 2 transformations',
  ];

  searchQuery: string = '';

  canvasWidgets: DashboardWidget[] = [];
  selectedWidget: DashboardWidget | null = null;

  activeConfigTab: string = 'donnees';
  configTabs = [
    { id: 'donnees', label: 'Données' },
    { id: 'affichage', label: 'Affichage' },
    { id: 'filtres', label: 'Filtres' },
    { id: 'interactions', label: 'Interactions' },
  ];

  // --- Drag & resize state ---
  private dragMode: DragMode = null;
  private dragWidget: DashboardWidget | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartCol = 0;
  private dragStartRow = 0;
  private dragStartWidth = 0;
  private dragStartHeight = 0;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private dataService: DashboardDataService
  ) {}

  ngOnInit() {
    this.dashboardId = this.route.snapshot.paramMap.get('id');
    if (this.dashboardId) {
      const config = this.dataService.getDashboard(this.dashboardId);
      if (config) {
        this.dashboardName = config.name;
        this.status = config.status || 'Brouillon';
        // copie profonde pour ne pas modifier la source avant "Enregistrer"
        this.canvasWidgets = JSON.parse(JSON.stringify(config.widgets));
        this.selectedWidget = this.canvasWidgets[0] || null;
      }
    }
  }

  goBack() {
    this.router.navigate(['/']);
  }

  onSave() {
    if (this.dashboardId) {
      this.dataService.updateDashboardWidgets(this.dashboardId, this.canvasWidgets);
      console.log('Enregistré', this.dashboardId, this.canvasWidgets);
    }
  }

  onPublish() {
    this.onSave();
    this.status = 'Publié';
    if (this.dashboardId) {
      this.dataService.updateDashboardStatus(this.dashboardId, 'Publié');
    }
  }

  get filteredWidgetTypes(): WidgetType[] {
    if (!this.searchQuery.trim()) return this.widgetTypes;
    const q = this.searchQuery.toLowerCase();
    return this.widgetTypes.filter((w) => w.name.toLowerCase().includes(q));
  }

  private getNextPosition(): { col: number; row: number } {
    const perRow = 2;
    const widthPerItem = 6;
    const heightPerItem = 4;
    const index = this.canvasWidgets.length;
    const col = (index % perRow) * widthPerItem + 1;
    const row = Math.floor(index / perRow) * heightPerItem + 1;
    return { col, row };
  }

  addWidgetFromCatalog(wt: WidgetType) {
    const pos = this.getNextPosition();
    const kind = this.kindMap[wt.icon] || 'empty';
    const id = 'w' + Date.now();
    const common = {
      id,
      title: wt.name,
      dataSource: '— Aucune —',
      col: pos.col,
      row: pos.row,
      width: 6,
      height: 4,
    };

    let newWidget: DashboardWidget;
    switch (kind) {
      case 'kpi':
        newWidget = { ...common, kind: 'kpi', value: '0', trend: null, trendLabel: '' };
        break;
      case 'donut':
        newWidget = { ...common, kind: 'donut', data: [] };
        break;
      case 'bar':
        newWidget = { ...common, kind: 'bar', data: [], maxValue: 100 };
        break;
      case 'table':
        newWidget = { ...common, kind: 'table', columns: [], rows: [], recordCount: 0 };
        break;
      default:
        newWidget = { ...common, kind: 'empty' };
    }

    this.canvasWidgets.push(newWidget);
    this.selectedWidget = newWidget;
  }

  selectWidget(w: DashboardWidget) {
    this.selectedWidget = w;
  }

  deleteWidget(w: DashboardWidget) {
    this.canvasWidgets = this.canvasWidgets.filter((x) => x.id !== w.id);
    this.selectedWidget = null;
  }

  hasDataSource(w: DashboardWidget): boolean {
    return w.dataSource !== '— Aucune —';
  }

  getDonutGradient(w: DonutWidget): string {
    const total = w.data.reduce((sum, d) => sum + d.value, 0);
    if (!total) return '#e5e7eb';
    let acc = 0;
    const stops: string[] = [];
    for (const d of w.data) {
      const start = (acc / total) * 360;
      acc += d.value;
      const end = (acc / total) * 360;
      stops.push(`${d.color} ${start}deg ${end}deg`);
    }
    return `conic-gradient(${stops.join(', ')})`;
  }

  // --- Drag (déplacement) ---
  startDrag(event: MouseEvent, w: DashboardWidget) {
    event.preventDefault();
    event.stopPropagation();
    this.selectWidget(w);
    this.dragMode = 'move';
    this.dragWidget = w;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragStartCol = w.col;
    this.dragStartRow = w.row;
  }

   // --- Resize (redimensionnement) : coin, bord droit ou bord bas ---
  startResize(
    event: MouseEvent,
    w: DashboardWidget,
    mode: 'resize' | 'resize-x' | 'resize-y' = 'resize'
  ) {
    event.preventDefault();
    event.stopPropagation();
    this.selectWidget(w);
    this.dragMode = mode;
    this.dragWidget = w;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragStartWidth = w.width;
    this.dragStartHeight = w.height;
  }

    @HostListener('window:mousemove', ['$event'])
  onMouseMove(event: MouseEvent) {
    if (!this.dragMode || !this.dragWidget || !this.canvasGridRef) return;

    const rect = this.canvasGridRef.nativeElement.getBoundingClientRect();
    const colWidth = rect.width / this.GRID_COLUMNS;
    const rowUnit = this.ROW_HEIGHT + this.ROW_GAP;

    const deltaCol = Math.round((event.clientX - this.dragStartX) / colWidth);
    const deltaRow = Math.round((event.clientY - this.dragStartY) / rowUnit);

    if (this.dragMode === 'move') {
      let newCol = this.dragStartCol + deltaCol;
      let newRow = this.dragStartRow + deltaRow;

      newCol = Math.max(1, Math.min(newCol, this.GRID_COLUMNS - this.dragWidget.width + 1));
      newRow = Math.max(1, newRow);

      this.dragWidget.col = newCol;
      this.dragWidget.row = newRow;
      return;
    }

    // Redimensionnement : la largeur et/ou la hauteur selon la poignée utilisée
    if (this.dragMode !== 'resize-y') {
      const newWidth = this.dragStartWidth + deltaCol;
      this.dragWidget.width = Math.max(2, Math.min(newWidth, this.GRID_COLUMNS - this.dragWidget.col + 1));
    }
    if (this.dragMode !== 'resize-x') {
      this.dragWidget.height = Math.max(2, this.dragStartHeight + deltaRow);
    }
  }

  @HostListener('window:mouseup')
  onMouseUp() {
    this.dragMode = null;
    this.dragWidget = null;
  }
}