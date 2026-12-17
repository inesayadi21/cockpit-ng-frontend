import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule, Share2 } from 'lucide-angular';
import { DashboardDataService, DashboardWidget, DonutWidget, FilterDef } from '../../services/dashboard-data';
import { ShareModal } from '../../components/share-modal/share-modal';

interface RawData {
  columns: string[];
  rows: string[][];
}

@Component({
  selector: 'app-dashboard-viewer',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ShareModal],
  templateUrl: './dashboard-viewer.html',
  styleUrl: './dashboard-viewer.css',
})
export class DashboardViewer implements OnInit, OnDestroy {
  dashboardId: string | null = null;
  dashboardName: string = '';
  status: string = '';
  widgets: DashboardWidget[] = [];
  filters: FilterDef[] = [];
  readonly ShareIcon = Share2;
  // Rafraîchissement automatique
  readonly intervalOptions = [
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
  refreshInterval: number = 60;
  autoRefreshEnabled: boolean = true;
  secondsRemaining: number = 60;
  lastRefresh: Date = new Date();
  isRefreshing: boolean = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  // Kiosque
  kioskMode: boolean = false;

  // Fenêtre "Voir les données"
  dataWidget: DashboardWidget | null = null;
  rawData: RawData = { columns: [], rows: [] };

  // Partage
  showShareModal: boolean = false;
  toast: string = '';
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly levelLabels: Record<string, string> = {
    private: 'Privé',
    designated: 'Utilisateurs désignés',
    group: 'Groupe',
    organization: 'Organisation',
  };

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
        this.status = config.status;
        this.widgets = config.widgets;
        this.filters = config.filters.map((f) => ({ ...f }));
      }
    }
    this.timer = setInterval(() => this.tick(), 1000);
  }

  ngOnDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  // ---------- Rafraîchissement ----------

  private tick() {
    // Pause automatique : onglet caché, rafraîchissement désactivé ou mis en pause
    if (this.refreshInterval === 0 || !this.autoRefreshEnabled || document.hidden) return;
    this.secondsRemaining--;
    if (this.secondsRemaining <= 0) {
      this.refreshData();
      this.secondsRemaining = this.refreshInterval;
    }
  }

  get remainingLabel(): string {
    const s = this.secondsRemaining;
    if (s < 60) return s + 's';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  }

  onIntervalChange(seconds: number) {
    this.refreshInterval = seconds;
    this.secondsRemaining = seconds;
    if (seconds > 0) this.autoRefreshEnabled = true;
  }

  toggleAutoRefresh() {
    if (this.refreshInterval === 0) return;
    this.autoRefreshEnabled = !this.autoRefreshEnabled;
    if (this.autoRefreshEnabled) this.secondsRemaining = this.refreshInterval;
  }

  refreshData() {
    // TODO: recharger les vraies données depuis le backend
    this.isRefreshing = true;
    this.lastRefresh = new Date();
    setTimeout(() => (this.isRefreshing = false), 700);
  }

  manualRefresh() {
    this.secondsRemaining = this.refreshInterval;
    this.refreshData();
  }

  // ---------- Kiosque ----------

  toggleKiosk() {
    this.kioskMode = !this.kioskMode;
    if (this.kioskMode) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // Quitter le plein écran avec Échap quitte aussi le mode kiosque
  @HostListener('document:fullscreenchange')
  onFullscreenChange() {
    if (this.kioskMode && !document.fullscreenElement) {
      this.kioskMode = false;
    }
  }

  // ---------- Navigation ----------

  goBack() {
    this.router.navigate(['/']);
  }

  onEdit() {
    this.router.navigate(['/dashboard', this.dashboardId, 'edit']);
  }

  resetFilters() {
    if (this.dashboardId) {
      const config = this.dataService.getDashboard(this.dashboardId);
      if (config) {
        this.filters = config.filters.map((f) => ({ ...f }));
      }
    }
  }

  // ---------- Partage ----------

  onShare() {
    this.showShareModal = true;
  }

  closeShareModal() {
    this.showShareModal = false;
  }

  onShareSave(event: { level: string; people: unknown[] }) {
    const label = this.levelLabels[event.level] ?? event.level;
    this.showToast('Partage enregistré : ' + label);
  }

  private showToast(message: string) {
    this.toast = message;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (this.toast = ''), 3000);
  }

  // ---------- Données brutes et export ----------

  getRawData(w: DashboardWidget): RawData {
    switch (w.kind) {
      case 'kpi':
        return {
          columns: ['Indicateur', 'Valeur', 'Tendance (%)'],
          rows: [[w.title, w.value, w.trend === null ? '' : String(w.trend)]],
        };
      case 'donut':
        return { columns: ['Libellé', 'Part (%)'], rows: w.data.map((d) => [d.label, String(d.value)]) };
      case 'bar':
        return { columns: ['Libellé', 'Valeur'], rows: w.data.map((d) => [d.label, String(d.value)]) };
      case 'table':
        return { columns: w.columns, rows: w.rows };
      default:
        return { columns: [], rows: [] };
    }
  }

  hasData(w: DashboardWidget): boolean {
    return this.getRawData(w).rows.length > 0;
  }

  openData(w: DashboardWidget) {
    this.rawData = this.getRawData(w);
    this.dataWidget = w;
  }

  closeData() {
    this.dataWidget = null;
  }

  exportCsv(w: DashboardWidget) {
    const data = this.getRawData(w);
    if (!data.rows.length) return;
    const esc = (v: string) => '"' + v.replace(/"/g, '""') + '"';
    const lines = [data.columns, ...data.rows].map((r) => r.map(esc).join(';'));
    // BOM + séparateur ";" : s'ouvre correctement dans Excel en français
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.slug(w.title) + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  private slug(text: string): string {
    return (
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'donnees'
    );
  }

  // ---------- Affichage ----------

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
}