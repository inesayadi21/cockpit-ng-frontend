import { account, logout, online } from '../../services/api';
import { theme, toggleTheme } from '../../services/theme';
import { TranslatePipe } from '../../services/i18n';
import { Component, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideAngularModule, LayoutGrid, Database, Settings as SettingsIcon, ChevronUp, LogOut, Moon, Sun } from 'lucide-angular';

@Component({
  selector: 'app-sidebar',
  imports: [TranslatePipe, RouterLink, RouterLinkActive, LucideAngularModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
  host: { '(document:keydown.escape)': 'menu.set(false)' },
})
export class Sidebar {
  readonly GridIcon = LayoutGrid;
  readonly DbIcon = Database;
  readonly SettingsIcon = SettingsIcon;
  readonly ChevronIcon = ChevronUp;
  readonly LogoutIcon = LogOut;
  readonly MoonIcon = Moon;
  readonly SunIcon = Sun;
  readonly theme = theme;
  readonly toggleTheme = toggleTheme;
  readonly online = online;
  /** Menu du profil, ouvert par le bouton en bas de la barre */
  readonly menu = signal(false);
  /** Déconnexion en cours : évite le double-clic */
  readonly leaving = signal(false);
  readonly name = account()?.name ?? 'Ines Ayadi';
  readonly role = online ? (account()?.admin ? 'Administrateur' : 'Utilisateur') : 'Stagiaire';
  readonly team = account()?.team;
  readonly initials = this.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  async leave(): Promise<void> {
    this.leaving.set(true);
    await logout(); // en cas d'échec, un bandeau prévient l'utilisateur
    this.leaving.set(false);
    this.menu.set(false);
  }
}