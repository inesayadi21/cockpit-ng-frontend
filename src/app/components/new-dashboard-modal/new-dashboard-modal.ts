import { TranslatePipe } from '../../services/i18n';
import { DialogFocus } from '../../directives/dialog-focus';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-new-dashboard-modal',
  imports: [TranslatePipe, FormsModule, DialogFocus],
  host: { '(document:keydown.escape)': 'open ? closed.emit() : null' },
  templateUrl: './new-dashboard-modal.html',
  styleUrl: './new-dashboard-modal.css',
})
export class NewDashboardModal {
  @Input() open: boolean = false;
  @Output() closed = new EventEmitter<void>();
  @Output() create = new EventEmitter<{ name: string; description: string; color: string; template: string }>();

  name: string = '';
  description: string = '';
  selectedColor: string = '#2563eb';
  selectedTemplate: string = 'blank';

  colors = [
    { value: '#2563eb', name: 'Bleu' },
    { value: '#16a34a', name: 'Vert' },
    { value: '#ea580c', name: 'Orange' },
    { value: '#9333ea', name: 'Violet' },
    { value: '#dc2626', name: 'Rouge' },
    { value: '#0891b2', name: 'Turquoise' },
  ];

  templates = [
    { id: 'blank', icon: '▦', title: 'Tableau de bord vide', desc: 'Partez d\'une grille vierge.' },
    { id: 'treasury', icon: '💼', title: 'Suivi de trésorerie', desc: 'CA, encours et recouvrement.' },
    { id: 'sales', icon: '📈', title: 'Suivi des ventes', desc: 'Performance commerciale.' },
    { id: 'hr', icon: '👥', title: 'Tableau de bord RH', desc: 'Effectifs et masse salariale.' },
  ];

  onCreate() {
    this.create.emit({
      name: this.name,
      description: this.description,
      color: this.selectedColor,
      template: this.selectedTemplate,
    });
    this.resetAndClose();
  }

  resetAndClose() {
    this.name = '';
    this.description = '';
    this.selectedColor = '#2563eb';
    this.selectedTemplate = 'blank';
    this.closed.emit();
  }
}