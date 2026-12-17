import { TranslatePipe } from '../../services/i18n';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface SharedPerson {
  name: string;
  initials: string;
  role: string; // 'Edition' | 'Lecture'
}

@Component({
  selector: 'app-share-modal',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule],
  templateUrl: './share-modal.html',
  styleUrl: './share-modal.css',
})
export class ShareModal {
  @Input() open: boolean = false;
  @Input() dashboardName: string = '';
  @Output() close = new EventEmitter<void>();
  @Output() save = new EventEmitter<{ level: string; people: SharedPerson[] }>();

  level: string = 'private';

  levels = [
    { id: 'private', icon: '🔒', label: 'Privé', desc: 'Vous uniquement.' },
    { id: 'designated', icon: '👤', label: 'Utilisateurs désignés', desc: 'Personnes spécifiques.' },
    { id: 'group', icon: '👥', label: 'Groupe / équipe', desc: "Tous les membres d'un groupe." },
    { id: 'organization', icon: '🌐', label: 'Organisation', desc: 'Tous les utilisateurs authentifiés.' },
  ];

  people: SharedPerson[] = [
    { name: 'Sonia Ben Youssef', initials: 'SB', role: 'Edition' },
    { name: 'Karim Jelassi', initials: 'KJ', role: 'Lecture' },
    { name: 'Équipe Finance', initials: 'ÉF', role: 'Lecture' },
  ];

  removePerson(p: SharedPerson) {
    this.people = this.people.filter((x) => x !== p);
  }

  onCancel() {
    this.close.emit();
  }

  onSave() {
    this.save.emit({ level: this.level, people: this.people });
    this.close.emit();
  }
}