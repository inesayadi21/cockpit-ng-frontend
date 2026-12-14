import { Component } from '@angular/core';
import { LucideAngularModule, Search, CircleHelp, Bell } from 'lucide-angular';

@Component({
  selector: 'app-topbar',
  imports: [LucideAngularModule],
  templateUrl: './topbar.html',
  styleUrl: './topbar.css',
})
export class Topbar {
  readonly SearchIcon = Search;
  readonly HelpIcon = CircleHelp;
  readonly BellIcon = Bell;
}