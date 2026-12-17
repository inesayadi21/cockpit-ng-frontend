import { TestBed } from '@angular/core/testing';

import { auditLog } from './audit-log';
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

  it('retient les personnes du partage, mais pas dans une copie', () => {
    service.updateAccess('2', 'Groupe', [{ name: 'Équipe Finance', role: 'Lecture' }]);
    service.duplicateDashboard('2');
    const people = (name: string) => service.summaries.find((s) => s.name === name)!.people;
    expect(people('Suivi de trésorerie')).toEqual([{ name: 'Équipe Finance', role: 'Lecture' }]);
    expect(people('Suivi de trésorerie (copie)')).toBeUndefined();
    expect(auditLog().slice(0, 2).map((e) => e.event)).toEqual([
      'Création de tableau de bord', 'Partage du tableau de bord',
    ]);
    expect(auditLog()[1].detail).toBe('Suivi de trésorerie · Groupe · Équipe Finance (Lecture)');
  });

  it('garde la version précédente à chaque enregistrement qui change quelque chose', () => {
    const config = service.getDashboard('2')!;
    service.saveDashboard({ ...config, status: 'Brouillon' });
    expect(service.getVersions('2')).toEqual([]);

    for (let i = 1; i <= 12; i++) service.saveDashboard({ ...service.getDashboard('2')!, name: 'V' + i });
    const versions = service.getVersions('2');
    expect(versions.length).toBe(10);
    expect(versions[0].config.name).toBe('V11');

    service.deleteDashboard('2');
    expect(service.getVersions('2')).toEqual([]);
  });

  it('supprime un tableau de bord de la liste et du stockage', () => {
    service.deleteDashboard('1');

    expect(service.summaries.some((s) => s.id === '1')).toBe(false);
    expect(new DashboardDataService().getDashboard('1')).toBeUndefined();
  });
});
