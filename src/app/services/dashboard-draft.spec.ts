import { TestBed } from '@angular/core/testing';
import { DashboardDataService } from './dashboard-data';

describe('Sauvegarde automatique', () => {
  let service: DashboardDataService;
  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(DashboardDataService);
  });

  it('garde le brouillon à part jusqu’à l’enregistrement', () => {
    const saved = service.getDashboard('2')!;
    service.saveDraft({ ...saved, name: 'En cours' });
    service.updateAccess('2', 'Privé', []); // partager ne doit pas faire perdre le brouillon

    expect(service.getDashboard('2')!.name).toBe(saved.name);
    expect(service.getDraft('2')!.config.name).toBe('En cours');

    service.saveDashboard(service.getDraft('2')!.config);
    expect(service.getDashboard('2')!.name).toBe('En cours');
    expect(service.getDraft('2')).toBeNull();
  });

  it('ignore un brouillon illisible', () => {
    localStorage.setItem('cockpitng.draft.v1.2', '{oups');
    expect(service.getDraft('2')).toBeNull();
  });
});
