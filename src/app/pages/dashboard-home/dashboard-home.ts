import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NewDashboardModal } from '../../components/new-dashboard-modal/new-dashboard-modal';
import { ShareModal } from '../../components/share-modal/share-modal';
import { Router } from '@angular/router'; 

interface Dashboard {
  id: string;
  name: string;
  description: string;
  status?: string;
  widgets: number;
  access: string;
  updated: string;
  favorite: boolean;
  shared: boolean;
  color: string;
}

@Component({
  selector: 'app-dashboard-home',
  imports: [CommonModule, FormsModule, NewDashboardModal, ShareModal],
  templateUrl: './dashboard-home.html',
  styleUrl: './dashboard-home.css',
})
export class DashboardHome {
  activeTab: string = 'mine';
  view: string = 'grid';
  sort: string = 'updated';
  search: string = '';
  showModal: boolean = false;
  openMenuId: string | null = null;
  showShareModal: boolean = false;     
  dashboardToShare: Dashboard | null = null; 
  constructor(private router: Router) {} 


  tabs = [
    { id: 'mine', label: 'Mes tableaux de bord' },
    { id: 'shared', label: 'Partagés avec moi' },
    { id: 'recent', label: 'Récents' },
    { id: 'favorites', label: 'Favoris' },
  ];

  dashboards: Dashboard[] = [
  {
    id: '1',
    name: 'Tableau de bord RH',
    description: 'Effectifs, absences et masse salariale.',
    status: 'Brouillon',
    widgets: 1,
    access: 'Privé',
    updated: 'il y a 7 j',
    favorite: false,
    shared: false,
    color: '#8b5cf6',
  },
  {
    id: '2',
    name: 'Suivi de trésorerie',
    description: 'Vue consolidée du CA, des encours et du recouvrement.',
    widgets: 8,
    access: 'Organisation',
    updated: 'il y a 8 j',
    favorite: true,
    shared: false,
    color: '#2563eb',
  },
  {
    id: '3',
    name: 'Suivi des ventes',
    description: 'Performance commerciale par région et par secteur.',
    widgets: 3,
    access: 'Groupe',
    updated: 'il y a 11 j',
    favorite: false,
    shared: true,
    color: '#16a34a',
  },
  {
    id: '4',
    name: 'Activité cabinet dentaire',
    description: 'Rendez-vous, activité et chiffre d\'affaires par praticien.',
    widgets: 3,
    access: 'Privé',
    updated: 'il y a 2 j',
    favorite: false,
    shared: false,
    color: '#f97316',
  },
];

  get filteredDashboards(): Dashboard[] {
    let list = [...this.dashboards];

    if (this.activeTab === 'mine') {
      list = list.filter((d) => !d.shared);
    } else if (this.activeTab === 'shared') {
      list = list.filter((d) => d.shared);
    } else if (this.activeTab === 'favorites') {
      list = list.filter((d) => d.favorite);
    }

    if (this.search.trim()) {
      const q = this.search.toLowerCase();
      list = list.filter((d) => d.name.toLowerCase().includes(q));
    }

    list.sort((a, b) => {
      if (this.sort === 'name') return a.name.localeCompare(b.name);
      return 0;
    });

    if (this.activeTab === 'recent') {
      list = list.slice(0, 6);
    }

    return list;
  }

  toggleFavorite(d: Dashboard) {
    d.favorite = !d.favorite;
  }

  toggleMenu(d: Dashboard, event: MouseEvent) {
    event.stopPropagation();
    this.openMenuId = this.openMenuId === d.id ? null : d.id;
  }

  closeMenu() {
    this.openMenuId = null;
  }

  editDashboard(d: Dashboard) {
    this.closeMenu();
    this.router.navigate(['/dashboard', d.id, 'edit']);
  }

  duplicateDashboard(d: Dashboard) {
    this.closeMenu();
    const copy: Dashboard = {
      ...d,
      id: (this.dashboards.length + 1).toString(),
      name: d.name + ' (copie)',
      updated: "à l'instant",
      favorite: false,
      shared: false,
    };
    this.dashboards.unshift(copy);
  }

  
  shareDashboard(d: Dashboard) {
    this.closeMenu();
    this.dashboardToShare = d;
    this.showShareModal = true;
  }
  closeShareModal() {
    this.showShareModal = false;
    this.dashboardToShare = null;
  }

  onCreateDashboard(data: any) {
    const newDashboard: Dashboard = {
      id: (this.dashboards.length + 1).toString(),
      name: data.name || 'Nouveau tableau de bord',
      description: data.description || '',
      widgets: 0,
      access: 'Privé',
      updated: "à l'instant",
      favorite: false,
      shared: false,
      color: data.color || '#2563eb',
    };
    this.dashboards.unshift(newDashboard);
    this.showModal = false;
  }
 onShareSave(event: { level: string; people: any[] }) {
    if (this.dashboardToShare) {
      const labels: Record<string, string> = {
        private: 'Privé',
        designated: 'Utilisateurs désignés',
        group: 'Groupe',
        organization: 'Organisation',
      };
      this.dashboardToShare.access = labels[event.level] || this.dashboardToShare.access;
      this.dashboardToShare.shared = event.level !== 'private';
    }
    this.closeShareModal();
  }
  openDashboard(d: Dashboard) {
  this.router.navigate(['/dashboard', d.id]);
}
}