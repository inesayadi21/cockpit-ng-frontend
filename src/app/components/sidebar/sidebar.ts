import { TranslatePipe } from '../../services/i18n';
import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideAngularModule, LayoutGrid, Database, Settings as SettingsIcon, ChevronDown } from 'lucide-angular';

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
}