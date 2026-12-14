import { Routes } from '@angular/router';
import { DashboardHome } from './pages/dashboard-home/dashboard-home';
import { DashboardEditor } from './pages/dashboard-editor/dashboard-editor';
import { DashboardViewer } from './pages/dashboard-viewer/dashboard-viewer'; // 👈 ajoute
import { Settings } from './pages/settings/settings';
import { Queries } from './pages/queries/queries';
export const routes: Routes = [
  { path: 'parametres', component: Settings },
  { path: '', component: DashboardHome },
  { path: 'dashboard/:id', component: DashboardViewer }, // 👈 ajoute (avant la route /edit)
  { path: 'dashboard/:id/edit', component: DashboardEditor },
  { path: 'requetes', component: Queries },
];