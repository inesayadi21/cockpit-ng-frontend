import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appConfig } from '../../app.config';
import { DashboardEditor } from './dashboard-editor';

describe('DashboardEditor', () => {
  let component: DashboardEditor;
  let fixture: ComponentFixture<DashboardEditor>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardEditor],
      providers: appConfig.providers,
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardEditor);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('annule et rétablit, sans toucher au statut publié', () => {
    component.config = {
      id: 'x', name: 'Avant', status: 'Brouillon', columns: 12, density: 'compact', refreshSeconds: 0, filters: [], widgets: [],
    };
    component.patchConfig({ name: 'Après' });
    component.patchConfig({ name: 'Après tout' }); // même frappe : une seule étape
    component.config = { ...component.config, status: 'Publié' };

    component.undo();
    expect(component.config).toMatchObject({ name: 'Avant', status: 'Publié' });
    expect(component.canUndo).toBe(false);
    component.redo();
    expect(component.config.name).toBe('Après tout');
  });
});
