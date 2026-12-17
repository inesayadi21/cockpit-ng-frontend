import { TranslatePipe } from '../../services/i18n';
import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { ACCESS_LABELS, SharedPerson } from '../../services/dashboard-data';

@Component({
  selector: 'app-share-modal',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule],
  templateUrl: './share-modal.html',
  styleUrl: './share-modal.css',
})
export class ShareModal implements OnChanges {
  @Input() open: boolean = false;
  @Input() dashboardName: string = '';
  /** Partage actuel, affiché à l'ouverture */
  @Input() access: string = 'Privé';
  @Input() currentPeople: SharedPerson[] = [];
  @Output() close = new EventEmitter<void>();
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

  // TODO : annuaire de démonstration, à remplacer par celui de l'application hôte
  readonly directory = ['Sonia Ben Youssef', 'Karim Jelassi', 'Équipe Finance'];

  ngOnChanges() {
    if (!this.open) return;
    this.level = Object.keys(ACCESS_LABELS).find((id) => ACCESS_LABELS[id] === this.access) ?? 'private';
    this.people = this.currentPeople.map((p) => ({ ...p }));
    this.newPerson = '';
  }

  addPerson() {
    const name = this.newPerson.trim();
    this.newPerson = '';
    if (!name || this.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) return;
    this.people = [...this.people, { name, role: 'Lecture' }];
  }

  initials(name: string): string {
    const words = name.trim().split(/\s+/);
    return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
  }

  trackByName(_: number, p: SharedPerson) {
    return p.name;
  }

  removePerson(p: SharedPerson) {
    this.people = this.people.filter((x) => x !== p);
  }

  onCancel() {
    this.close.emit();
  }

  onSave() {
    this.addPerson(); // un nom saisi mais pas encore ajouté ne doit pas être perdu
    this.save.emit({ level: this.level, people: this.people });
    this.close.emit();
  }
}