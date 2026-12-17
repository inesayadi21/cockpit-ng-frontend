import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DashboardSettingsModal } from './dashboard-settings-modal';
import { DashboardConfig } from '../../services/dashboard-data';
import { PERIODS } from '../../services/dashboard-filters';

const CONFIG: DashboardConfig = {
  id: 'd-test', name: 'Suivi', status: 'Brouillon', widgets: [], columns: 12, density: 'normal', refreshSeconds: 0,
  filters: [{ id: 'f1', label: 'Région', type: 'select', options: ['Tous', 'Tunis'], value: 'Tous' }],
} as DashboardConfig;

describe('DashboardSettingsModal', () => {
  let fixture: ComponentFixture<DashboardSettingsModal>;
  let component: DashboardSettingsModal;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DashboardSettingsModal] }).compileComponents();
    fixture = TestBed.createComponent(DashboardSettingsModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', CONFIG);
    await fixture.whenStable();
  });

  it('ne touche à rien avant « Appliquer »', () => {
    component.set({ name: 'Nouveau nom' });
    component.removeFilter('f1');
    expect(CONFIG.name).toBe('Suivi');
    expect(CONFIG.filters.length).toBe(1);
  });

  it('applique le nom saisi, ou garde l’ancien s’il est vide', () => {
    const saved: DashboardConfig[] = [];
    component.saved.subscribe((c) => saved.push(c));
    component.set({ name: '  Ventes  ' });
    component.apply();
    component.set({ name: '   ' });
    component.apply();
    expect(saved.map((c) => c.name)).toEqual(['Ventes', 'Suivi']);
  });

  it('adapte les choix quand le type du filtre change', () => {
    component.updateFilter('f1', { type: 'period' });
    expect(component.draft().filters[0].options).toEqual(PERIODS);
    expect(component.draft().filters[0].value).toBe(PERIODS[0]);
    component.updateFilter('f1', { type: 'multiselect' });
    expect(component.draft().filters[0].value).toEqual([]);
  });

  it('gère les valeurs par défaut multiples et les bornes', () => {
    component.updateFilter('f1', { type: 'multiselect', options: ['Tunis', 'Sousse'] });
    let f = component.draft().filters[0];
    component.toggleDefault(f, 'Tunis');
    f = component.draft().filters[0];
    component.toggleDefault(f, 'Sousse');
    expect(component.draft().filters[0].value).toEqual(['Tunis', 'Sousse']);
    component.updateFilter('f1', { type: 'range' });
    component.setBound(component.draft().filters[0], 0, 10);
    component.setBound(component.draft().filters[0], 1, 50);
    expect(component.draft().filters[0].value).toBe('10,50');
  });
});
