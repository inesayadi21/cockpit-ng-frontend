import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { DashboardDataService, DashboardWidget, DonutWidget, FilterDef } from '../../services/dashboard-data';

@Component({
  selector: 'app-dashboard-viewer',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './dashboard-viewer.html',
  styleUrl: './dashboard-viewer.css',
})
export class DashboardViewer implements OnDestroy {
  dashboardId: string | null = null;
  dashboardName: string = '';
  status: string = '';
  widgets: DashboardWidget[] = [];
  filters: FilterDef[] = [];

  // Auto-refresh
  autoRefreshEnabled: boolean = true;
  secondsRemaining: number = 60;
  private refreshTimer: any = null;

  // Kiosque
  kioskMode: boolean = false;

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
    this.startAutoRefresh();
  }

  ngOnDestroy() {
    this.stopAutoRefresh();
  }

  private startAutoRefresh() {
    this.stopAutoRefresh();
    this.refreshTimer = setInterval(() => {
      this.secondsRemaining--;
      if (this.secondsRemaining <= 0) {
        this.refreshData();
        this.secondsRemaining = 60;
      }
    }, 1000);
  }

  private stopAutoRefresh() {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  toggleAutoRefresh() {
    this.autoRefreshEnabled = !this.autoRefreshEnabled;
    if (this.autoRefreshEnabled) {
      this.secondsRemaining = 60;
      this.startAutoRefresh();
    } else {
      this.stopAutoRefresh();
    }
  }

  refreshData() {
    // TODO: recharger les vraies données depuis le backend
    console.log('Rafraîchissement des données pour', this.dashboardId);
  }

  manualRefresh() {
    this.secondsRemaining = 60;
    this.refreshData();
  }

  toggleKiosk() {
    this.kioskMode = !this.kioskMode;
    if (this.kioskMode) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  }

  goBack() {
    this.router.navigate(['/']);
  }

  onShare() {
    console.log('Partager depuis le viewer', this.dashboardId);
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

  getDonutGradient(w: DonutWidget): string {
    const total = w.data.reduce((sum, d) => sum + d.value, 0);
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