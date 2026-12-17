import { Routes } from '@angular/router';
import { DashboardHome } from './pages/dashboard-home/dashboard-home';

// Chaque page est téléchargée à sa première ouverture : le démarrage reste rapide.
export const routes: Routes = [
  { path: 'parametres', loadComponent: () => import('./pages/settings/settings').then((m) => m.Settings) },
  { path: '', component: DashboardHome },
  { path: 'dashboard/:id', loadComponent: () => import('./pages/dashboard-viewer/dashboard-viewer').then((m) => m.DashboardViewer) },
  { path: 'dashboard/:id/edit', loadComponent: () => import('./pages/dashboard-editor/dashboard-editor').then((m) => m.DashboardEditor) },
  { path: 'requetes', loadComponent: () => import('./pages/queries/queries').then((m) => m.Queries) },
];