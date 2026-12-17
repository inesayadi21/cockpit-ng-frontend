import { TranslatePipe } from '../../services/i18n';
import { Component } from '@angular/core';
import { LucideAngularModule, Clock, FileText, ShieldCheck, History } from 'lucide-angular';

@Component({
  selector: 'app-settings',
  imports: [TranslatePipe, LucideAngularModule],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings {
  readonly ClockIcon = Clock;
  readonly FileIcon = FileText;
  readonly ShieldIcon = ShieldCheck;
  readonly HistoryIcon = History;

  intervals = ['Désactivé', '5 secondes', '10 secondes', '30 secondes', '1 minute',
    '5 minutes', '15 minutes', '30 minutes', '1 heure'];

  security = [
    "Accès conditionné à l'authentification dans l'application hôte.",
    'Droits sur les données hérités de l\'application hôte.',
    'Toute modification de partage est auditée (auteur + horodatage).',
  ];

  limits = [
    '200 tableaux de bord personnels / utilisateur',
    '50 requêtes personnelles / utilisateur',
    '30 widgets / tableau de bord',
    '100 000 enregistrements / requête',
  ];

  audit = [
    { event: 'Partage du tableau de bord', detail: 'Suivi de trésorerie · Organisation · Lecture', author: 'Amine Haddad', date: '14 juil. 2026 09:12' },
    { event: 'Modification de requête', detail: "Chiffre d'affaires mensuel par client", author: 'Amine Haddad', date: '13 juil. 2026 16:40' },
    { event: 'Export de données', detail: 'Détail des encours · 5 240 enregistrements', author: 'Karim Jelassi', date: '13 juil. 2026 11:02' },
    { event: 'Création de tableau de bord', detail: 'Tableau de bord RH', author: 'Amine Haddad', date: '01 juil. 2026 10:00' },
  ];
}