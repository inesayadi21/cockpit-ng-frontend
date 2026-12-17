import { TranslatePipe } from '../../services/i18n';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-new-dashboard-modal',
  imports: [TranslatePipe, CommonModule, FormsModule],
  templateUrl: './new-dashboard-modal.html',
  styleUrl: './new-dashboard-modal.css',
})
export class NewDashboardModal {
  @Input() open: boolean = false;
  @Output() close = new EventEmitter<void>();
  @Output() create = new EventEmitter<{ name: string; description: string; color: string; template: string }>();

  name: string = '';
  description: string = '';
  selectedColor: string = '#2563eb';
  selectedTemplate: string = 'blank';

  colors: string[] = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#dc2626', '#0891b2'];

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
    this.close.emit();
  }
}