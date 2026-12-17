import { TestBed } from '@angular/core/testing';

import { DashboardDataService } from './dashboard-data';

describe('DashboardDataService', () => {
  let service: DashboardDataService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(DashboardDataService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('crée un brouillon vide et le conserve après rechargement', () => {
    const created = service.createDashboard({ name: 'Essai' });

    const reloaded = new DashboardDataService();
    expect(reloaded.getDashboard(created.id)?.name).toBe('Essai');
    expect(reloaded.getDashboard(created.id)?.status).toBe('Brouillon');
    expect(reloaded.getDashboard(created.id)?.widgets).toEqual([]);
  });

  it('duplique un tableau de bord sans lier la copie à l\'original', () => {
    service.duplicateDashboard('2');
    const copy = service.summaries.find((s) => s.name === 'Suivi de trésorerie (copie)')!;

    service.saveDashboard({ ...service.getDashboard(copy.id)!, widgets: [] });
    expect(service.getDashboard('2')!.widgets.length).toBe(8);
  });

  it('supprime un tableau de bord de la liste et du stockage', () => {
    service.deleteDashboard('1');

    expect(service.summaries.some((s) => s.id === '1')).toBe(false);
    expect(new DashboardDataService().getDashboard('1')).toBeUndefined();
  });
});
