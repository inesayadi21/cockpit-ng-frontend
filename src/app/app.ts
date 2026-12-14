import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterOutlet, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Sidebar } from './components/sidebar/sidebar';
import { Topbar } from './components/topbar/topbar';

@Component({
  selector: 'app-root',
  imports: [CommonModule, RouterOutlet, Sidebar, Topbar],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('cockpit-ng-frontend');
  isFullScreenRoute: boolean = false; // 👈 renommé pour plus de clarté

  constructor(private router: Router) {
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe((event: any) => {
        // 👇 masque sidebar/topbar pour /dashboard/:id ET /dashboard/:id/edit
        this.isFullScreenRoute = event.urlAfterRedirects.startsWith('/dashboard/');
      });
  }
}