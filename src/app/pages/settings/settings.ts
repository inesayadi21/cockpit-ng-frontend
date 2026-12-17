import { TranslatePipe } from '../../services/i18n';
import { DatePipe } from '@angular/common';
import { Component } from '@angular/core';
import { online } from '../../services/api';
import { auditLog, loadAudit } from '../../services/audit-log';
import { LucideAngularModule, Clock, FileText, ShieldCheck, History } from 'lucide-angular';

@Component({
  selector: 'app-settings',
  imports: [TranslatePipe, DatePipe, LucideAngularModule],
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

  readonly audit = auditLog;
  readonly online = online;

  constructor() {
    loadAudit();
  }
}