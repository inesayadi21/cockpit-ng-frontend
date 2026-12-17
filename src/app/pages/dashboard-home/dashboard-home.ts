import { PluralPipe, t, TranslatePipe } from '../../services/i18n';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  Archive, ArchiveRestore, Copy, Download, Ellipsis, Folder, Layers, LayoutGrid, List, LucideAngularModule, Pencil, Plus, Search, Share2, Star, Trash2, Upload, User, Users,
} from 'lucide-angular';
import { NewDashboardModal } from '../../components/new-dashboard-modal/new-dashboard-modal';
import { ShareModal } from '../../components/share-modal/share-modal';
import { ACCESS_LABELS, DashboardDataService, DashboardSummary, SharedPerson } from '../../services/dashboard-data';
import { LIMITS } from '../../services/limits';
import { DashboardTransfer } from '../../services/dashboard-transfer';

@Component({
  selector: 'app-dashboard-home',
  imports: [TranslatePipe, PluralPipe, CommonModule, FormsModule, LucideAngularModule, NewDashboardModal, ShareModal],
  templateUrl: './dashboard-home.html',
  styleUrl: './dashboard-home.css',
})
export class DashboardHome implements OnInit {
  readonly icons = {
    Archive, ArchiveRestore, Copy, Download, Ellipsis, Folder, Layers, LayoutGrid, List, Pencil, Plus, Search, Share2,
    Star, Trash2, Upload, User, Users,
  };
  private transfer = inject(DashboardTransfer);
  private cdr = inject(ChangeDetectorRef);
  /** Dossier affiché ; '' = tous */
  folder = '';
  importError = '';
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
    if (this.currentFolder) return 'Ce dossier ne contient rien dans cet onglet.';
    if (this.search.trim()) return 'Aucun tableau de bord ne correspond à votre recherche.';
    if (this.activeTab === 'shared') return 'Aucun tableau de bord ne vous a encore été partagé.';
    if (this.activeTab === 'favorites') return 'Cliquez sur l’étoile d’un tableau de bord pour le retrouver ici.';
    if (this.activeTab === 'archived') return 'Aucun tableau de bord archivé.';
    return 'Créez votre premier tableau de bord pour commencer.';
  }

  ngOnInit() {
    // Met à jour les dates relatives ("il y a 3 j") à chaque retour sur la page
    this.dataService.refresh();
    this.dataService.sync().then(() => this.cdr.markForCheck());
    try {
      const saved = JSON.parse(localStorage.getItem(this.PREFERENCES) ?? '{}');
      if (['grid', 'list'].includes(saved?.view)) this.view = saved.view;
      if (['updated', 'created', 'name', 'popular'].includes(saved?.sort)) this.sort = saved.sort;
    } catch {
      /* préférences illisibles : on garde l'affichage par défaut */
    }
  }

  private readonly PREFERENCES = 'cockpitng.home.v1';

  savePreferences() {
    try {
      localStorage.setItem(this.PREFERENCES, JSON.stringify({ view: this.view, sort: this.sort }));
    } catch {
      /* stockage indisponible : le choix vaudra pour cette visite */
    }
  }

  openCreation() {
    if (this.hasRoom()) this.showModal = true;
  }

  private hasRoom(): boolean {
    if (!this.dataService.isFull()) return true;
    alert(t('Vous avez atteint la limite de {0} tableaux de bord personnels.', LIMITS.dashboards));
    return false;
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

    if (this.currentFolder) list = list.filter((d) => d.folder === this.currentFolder);

    if (this.search.trim()) {
      const q = this.search.toLowerCase();
      list = list.filter((d) =>
        [d.name, d.description, d.folder ?? '', ...d.tags].some((text) => text.toLowerCase().includes(q))
      );
    }

    list.sort((a, b) => {
      if (this.sort === 'name') return a.name.localeCompare(b.name);
      if (this.sort === 'popular' && a.views !== b.views) return (b.views ?? 0) - (a.views ?? 0);
      if (this.sort === 'created') return b.createdAt.localeCompare(a.createdAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    if (this.activeTab === 'recent') {
      list = list.slice(0, 6);
    }

    return list;
  }

  // ---------- Dossiers ----------

  /** Un dossier existe tant qu'il contient au moins un tableau de bord. */
  get folders(): string[] {
    const names = this.dashboards.flatMap((d) => d.folder ?? []);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'fr'));
  }

  /** Le dossier choisi a pu disparaître (dernier tableau déplacé) : on revient alors à « Tous ». */
  get currentFolder(): string {
    return this.folders.includes(this.folder) ? this.folder : '';
  }

  trackByValue(_: number, value: string) {
    return value;
  }

  moveToFolder(d: DashboardSummary, name: string) {
    this.closeMenu();
    const wanted = name.trim();
    // « finance » rejoint « Finance » au lieu de créer un deuxième dossier
    const existing = this.folders.find((f) => f.toLowerCase() === wanted.toLowerCase());
    this.dataService.moveToFolder(d.id, existing ?? wanted);
  }

  // ---------- Import et export de la configuration ----------

  exportDashboard(d: DashboardSummary) {
    this.closeMenu();
    const file = this.transfer.export(d.id);
    if (!file) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${d.name.replace(/[\\/:*?"<>|]+/g, '-')}.cockpitng.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async importDashboard(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ''; // permet de choisir deux fois de suite le même fichier
    if (!file || !this.hasRoom()) return;
    const tooBig = file.size > 2_000_000;
    const id = tooBig ? null : this.transfer.import(await file.text());
    this.importError = id
      ? ''
      : tooBig
        ? t('« {0} » est trop volumineux (2 Mo maximum).', file.name)
        : t('« {0} » n’est pas une configuration de tableau de bord valable. Rien n’a été importé.', file.name);
    this.cdr.markForCheck();
    if (id) this.router.navigate(['/dashboard', id]);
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
    if (this.hasRoom()) this.dataService.duplicateDashboard(d.id);
  }

  canEdit(d: DashboardSummary): boolean {
    return this.dataService.canEdit(d.id);
  }

  isOwner(d: DashboardSummary): boolean {
    return this.dataService.isOwner(d.id);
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
    if (confirm(t('Supprimer le tableau de bord « {0} » ?', d.name))) {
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

  onShareSave(event: { level: string; people: SharedPerson[] }) {
    if (this.dashboardToShare) {
      const label = ACCESS_LABELS[event.level] ?? this.dashboardToShare.access;
      this.dataService.updateAccess(this.dashboardToShare.id, label, event.people);
    }
    this.closeShareModal();
  }

  openDashboard(d: DashboardSummary) {
    this.router.navigate(['/dashboard', d.id]);
  }
}