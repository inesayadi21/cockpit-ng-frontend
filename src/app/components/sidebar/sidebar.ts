import { account, logout, online } from '../../services/api';
import { theme, toggleTheme } from '../../services/theme';
import { TranslatePipe } from '../../services/i18n';
import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideAngularModule, LayoutGrid, Database, Settings as SettingsIcon, ChevronDown, LogOut, Moon, Sun } from 'lucide-angular';

@Component({
  selector: 'app-sidebar',
  imports: [TranslatePipe, RouterLink, RouterLinkActive, LucideAngularModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar {
  readonly GridIcon = LayoutGrid;
  readonly DbIcon = Database;
  readonly SettingsIcon = SettingsIcon;
  readonly ChevronIcon = ChevronDown;
  readonly LogoutIcon = LogOut;
  readonly MoonIcon = Moon;
  readonly SunIcon = Sun;
  readonly theme = theme;
  readonly toggleTheme = toggleTheme;
  readonly online = online;
  readonly logout = logout;
  readonly name = account()?.name ?? 'Ines Ayadi';
  readonly role = online ? (account()?.admin ? 'Administrateur' : 'Utilisateur') : 'Stagiaire';
  readonly initials = this.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
}