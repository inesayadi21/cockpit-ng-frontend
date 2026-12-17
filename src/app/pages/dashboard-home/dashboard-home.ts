import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  Archive, ArchiveRestore, Copy, Ellipsis, Layers, LayoutGrid, List, LucideAngularModule, Pencil, Plus, Search, Share2, Star, Trash2, Users,
} from 'lucide-angular';
import { NewDashboardModal } from '../../components/new-dashboard-modal/new-dashboard-modal';
import { ShareModal } from '../../components/share-modal/share-modal';
import { ACCESS_LABELS, DashboardDataService, DashboardSummary } from '../../services/dashboard-data';

@Component({
  selector: 'app-dashboard-home',
  imports: [CommonModule, FormsModule, LucideAngularModule, NewDashboardModal, ShareModal],
  templateUrl: './dashboard-home.html',
  styleUrl: './dashboard-home.css',
})
export class DashboardHome implements OnInit {
  readonly icons = {
    Archive, ArchiveRestore, Copy, Ellipsis, Layers, LayoutGrid, List, Pencil, Plus, Search, Share2, Star, Trash2, Users,
  };
  activeTab: string = 'mine';
  view: string = 'grid';
  sort: string = 'updated';
  search: string = '';
  showModal: boolean = false;
  openMenuId: string | null = null;
  showShareModal: boolean = false;
  dashboardToShare: DashboardSummary | null = null;

  constructor(
    private router: Router,
    private dataService: DashboardDataService
  ) {}

  private readonly baseTabs = [
    { id: 'mine', label: 'Mes tableaux de bord' },
    { id: 'shared', label: 'Partagés avec moi' },
    { id: 'recent', label: 'Récents' },
    { id: 'favorites', label: 'Favoris' },
  ];

  /** L'onglet « Archivés » n'apparaît que s'il contient quelque chose. */
  get tabs() {
    const hasArchived = this.dashboards.some((d) => d.archived);
    return hasArchived || this.activeTab === 'archived'
      ? [...this.baseTabs, { id: 'archived', label: 'Archivés' }]
      : this.baseTabs;
  }

  get emptyText(): string {
    if (this.search.trim()) return 'Aucun tableau de bord ne correspond à votre recherche.';
    if (this.activeTab === 'shared') return 'Aucun tableau de bord ne vous a encore été partagé.';
    if (this.activeTab === 'favorites') return 'Cliquez sur l’étoile d’un tableau de bord pour le retrouver ici.';
    if (this.activeTab === 'archived') return 'Aucun tableau de bord archivé.';
    return 'Créez votre premier tableau de bord pour commencer.';
  }

  ngOnInit() {
    // Met à jour les dates relatives ("il y a 3 j") à chaque retour sur la page
    this.dataService.refresh();
  }

  get dashboards(): DashboardSummary[] {
    return this.dataService.summaries;
  }

  get filteredDashboards(): DashboardSummary[] {
    let list = this.dashboards.filter((d) => d.archived === (this.activeTab === 'archived'));

    if (this.activeTab === 'mine') {
      list = list.filter((d) => !d.shared);
    } else if (this.activeTab === 'shared') {
      list = list.filter((d) => d.shared);
    } else if (this.activeTab === 'favorites') {
      list = list.filter((d) => d.favorite);
    }

    if (this.search.trim()) {
      const q = this.search.toLowerCase();
      list = list.filter((d) =>
        [d.name, d.description, ...d.tags].some((text) => text.toLowerCase().includes(q))
      );
    }

    list.sort((a, b) => {
      if (this.sort === 'name') return a.name.localeCompare(b.name);
      if (this.sort === 'created') return b.createdAt.localeCompare(a.createdAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    if (this.activeTab === 'recent') {
      list = list.slice(0, 6);
    }

    return list;
  }

  toggleFavorite(d: DashboardSummary) {
    this.dataService.toggleFavorite(d.id);
  }

  toggleMenu(d: DashboardSummary, event: MouseEvent) {
    event.stopPropagation();
    this.openMenuId = this.openMenuId === d.id ? null : d.id;
  }

  closeMenu() {
    this.openMenuId = null;
  }

  editDashboard(d: DashboardSummary) {
    this.closeMenu();
    this.router.navigate(['/dashboard', d.id, 'edit']);
  }

  duplicateDashboard(d: DashboardSummary) {
    this.closeMenu();
    this.dataService.duplicateDashboard(d.id);
  }

  trackById(_: number, item: { id: string }) {
    return item.id;
  }

  toggleArchive(d: DashboardSummary) {
    this.closeMenu();
    this.dataService.toggleArchive(d.id);
  }

  deleteDashboard(d: DashboardSummary) {
    this.closeMenu();
    if (confirm(`Supprimer le tableau de bord « ${d.name} » ?`)) {
      this.dataService.deleteDashboard(d.id);
    }
  }

  shareDashboard(d: DashboardSummary) {
    this.closeMenu();
    this.dashboardToShare = d;
    this.showShareModal = true;
  }

  closeShareModal() {
    this.showShareModal = false;
    this.dashboardToShare = null;
  }

  onCreateDashboard(data: { name: string; description: string; color: string; template: string }) {
    const created = this.dataService.createDashboard({
      ...data,
    });
    this.showModal = false;
    // On ouvre directement l'éditeur pour composer le tableau de bord
    this.router.navigate(['/dashboard', created.id, 'edit']);
  }

  onShareSave(event: { level: string; people: any[] }) {
    if (this.dashboardToShare) {
      const label = ACCESS_LABELS[event.level] ?? this.dashboardToShare.access;
      this.dataService.updateAccess(this.dashboardToShare.id, label);
    }
    this.closeShareModal();
  }

  openDashboard(d: DashboardSummary) {
    this.router.navigate(['/dashboard', d.id]);
  }
}