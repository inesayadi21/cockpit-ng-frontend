import { Component, signal } from '@angular/core';
import { login, state } from '../../services/api';
import { TranslatePipe } from '../../services/i18n';

/** Écran de connexion. Dans un vrai déploiement, l'application hôte connecte déjà l'utilisateur. */
@Component({
  selector: 'app-login',
  imports: [TranslatePipe],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  readonly state = state;
  busy = signal(false);
  error = signal('');

  async submit(event: Event, username: string, password: string) {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const result = await login(username.trim(), password);
    if (result === 'ok') return this.retry();
    this.busy.set(false);
    this.error.set(result === 'refused' ? 'Identifiant ou mot de passe incorrect.' : 'Le serveur ne répond pas. Réessayez dans un instant.');
  }

  retry() {
    location.reload();
  }
}
