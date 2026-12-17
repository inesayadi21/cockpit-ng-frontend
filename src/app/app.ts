import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Login } from './components/login/login';
import { Sidebar } from './components/sidebar/sidebar';
import { Topbar } from './components/topbar/topbar';
import { problem, state } from './services/api';
import { TranslatePipe } from './services/i18n';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Login, Sidebar, Topbar, TranslatePipe],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private router = inject(Router);
  readonly state = state;
  readonly problem = problem;

  /** Vrai sur les pages /dashboard/... (visionneuse et éditeur) : plein écran, sans sidebar ni topbar. */
  fullScreen = signal(false);

  constructor() {
    this.update(this.router.url);
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.update(e.urlAfterRedirects));
  }

  reload(): void {
    location.reload();
  }

  private update(url: string): void {
    this.fullScreen.set(/^\/dashboard\//.test(url));
  }
}