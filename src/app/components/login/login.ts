import { afterNextRender, Component, ElementRef, inject, Injector, signal } from '@angular/core';
import { login, signup, state } from '../../services/api';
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
  /** Connexion ou création de compte : deux formulaires sur le même écran */
  mode = signal<'login' | 'signup'>('login');

  private host = inject(ElementRef<HTMLElement>);
  private injector = inject(Injector);

  switchTo(mode: 'login' | 'signup') {
    this.error.set('');
    this.mode.set(mode);
    // Le bouton cliqué disparaît avec l'ancien formulaire : sans ceci, le focus clavier serait perdu
    // (le navigateur n'applique `autofocus` qu'au chargement de la page)
    afterNextRender(() => this.host.nativeElement.querySelector('input')?.focus(), { injector: this.injector });
  }

  async submit(event: Event, username: string, password: string) {
    event.preventDefault();
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const result = await login(username.trim(), password);
    if (result === 'ok') return this.retry();
    this.busy.set(false);
    this.error.set({
      refused: 'Identifiant ou mot de passe incorrect.',
      blocked: 'Trop de tentatives pour cet identifiant. Réessayez dans 5 minutes.',
      down: 'Le serveur ne répond pas. Réessayez dans un instant.',
    }[result]);
  }

  async register(event: Event, username: string, name: string, password: string, confirm: string) {
    event.preventDefault();
    if (this.busy()) return;
    // Vérification de confort, pour répondre tout de suite ; le serveur recontrôle tout
    if (password !== confirm) return this.error.set('Les deux mots de passe ne sont pas identiques.');
    if (new TextEncoder().encode(password).length > 72) return this.error.set('Mot de passe trop long (72 caractères au maximum).');
    this.busy.set(true);
    this.error.set('');
    const result = await signup(username.trim(), name.trim(), password);
    // Compte créé : on connecte tout de suite la personne avec ce qu'elle vient de choisir
    if (result === 'ok' && (await login(username.trim(), password)) === 'ok') return this.retry();
    this.busy.set(false);
    this.error.set({
      ok: 'Compte créé, mais la connexion a échoué. Connectez-vous.',
      taken: 'Cet identifiant ou ce nom est déjà utilisé. Choisissez-en un autre.',
      invalid: 'Vérifiez les champs : un des critères indiqués sous chaque champ n\'est pas respecté.',
      busy: 'Trop de comptes ont été créés récemment. Réessayez plus tard.',
      down: 'Le serveur ne répond pas. Réessayez dans un instant.',
    }[result]);
    if (result === 'ok') this.mode.set('login');
  }

  retry() {
    location.reload();
  }
}
