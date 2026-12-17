import { TranslatePipe } from '../../services/i18n';
import { DialogFocus } from '../../directives/dialog-focus';
import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { account, directory, online } from '../../services/api';
import { ACCESS_LABELS, SharedPerson } from '../../services/dashboard-data';

@Component({
  selector: 'app-share-modal',
  standalone: true,
  imports: [TranslatePipe, FormsModule, DialogFocus],
  host: { '(document:keydown.escape)': 'open ? onCancel() : null' },
  templateUrl: './share-modal.html',
  styleUrl: './share-modal.css',
})
export class ShareModal implements OnChanges {
  @Input() open: boolean = false;
  @Input() dashboardName: string = '';
  /** Partage actuel, affiché à l'ouverture */
  @Input() access: string = 'Privé';
  @Input() currentPeople: SharedPerson[] = [];
  @Output() closed = new EventEmitter<void>();
  @Output() save = new EventEmitter<{ level: string; people: SharedPerson[] }>();

  level: string = 'private';

  levels = [
    { id: 'private', icon: '🔒', label: 'Privé', desc: 'Vous uniquement.' },
    { id: 'designated', icon: '👤', label: 'Utilisateurs désignés', desc: 'Personnes spécifiques.' },
    { id: 'group', icon: '👥', label: 'Groupe / équipe', desc: "Tous les membres d'un groupe." },
    { id: 'organization', icon: '🌐', label: 'Organisation', desc: 'Tous les utilisateurs authentifiés.' },
  ];

  people: SharedPerson[] = [];
  newPerson = '';

  readonly online = online;
  /** Annuaire du serveur ; sans serveur, quelques noms de démonstration */
  readonly directory = online
    ? directory().filter((name) => name !== account()?.name)
    : ['Sonia Ben Youssef', 'Karim Jelassi', 'Équipe Finance'];
  /** Nom refusé : le serveur ne connaît que l'annuaire */
  unknown = '';

  ngOnChanges() {
    if (!this.open) return;
    this.level = Object.keys(ACCESS_LABELS).find((id) => ACCESS_LABELS[id] === this.access) ?? 'private';
    this.people = this.currentPeople.map((p) => ({ ...p }));
    this.newPerson = '';
    this.unknown = '';
  }

  addPerson() {
    let name = this.newPerson.trim();
    this.unknown = '';
    if (online && name) {
      const known = this.directory.find((n) => n.toLowerCase() === name.toLowerCase());
      if (!known) {
        this.unknown = name;
        return;
      }
      name = known;
    }
    this.newPerson = '';
    if (!name || this.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) return;
    this.people = [...this.people, { name, role: 'Lecture' }];
  }

  initials(name: string): string {
    const words = name.trim().split(/\s+/);
    return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
  }

  removePerson(p: SharedPerson) {
    this.people = this.people.filter((x) => x !== p);
  }

  onCancel() {
    this.closed.emit();
  }

  onSave() {
    if (this.level !== 'private') this.addPerson(); // un nom saisi mais pas encore ajouté ne doit pas être perdu
    if (this.unknown && this.level !== 'private') return;
    this.save.emit({ level: this.level, people: this.people });
    this.closed.emit();
  }
}