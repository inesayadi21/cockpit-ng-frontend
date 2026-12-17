import { TestBed } from '@angular/core/testing';
import { DashboardDataService } from './dashboard-data';
import { DashboardTransfer, parseDashboardFile } from './dashboard-transfer';
import { QueryStore } from './query-store';

describe('Import et export d’un tableau de bord', () => {
  beforeEach(() => localStorage.clear());

  it('recrée le tableau de bord avec ses widgets et réutilise les requêtes identiques', () => {
    const transfer = TestBed.inject(DashboardTransfer);
    const data = TestBed.inject(DashboardDataService);
    const store = TestBed.inject(QueryStore);
    const before = store.queries().length;

    const id = transfer.import(JSON.stringify(transfer.export('2')))!;

    expect(id).not.toBe('2');
    expect(data.getDashboard(id)!.status).toBe('Brouillon');
    expect(data.getDashboard(id)!.widgets.map((w) => w.title)).toEqual(
      data.getDashboard('2')!.widgets.map((w) => w.title),
    );
    expect(store.queries().length).toBe(before);
  });

  it('n’écrase pas une requête locale différente portant le même identifiant', () => {
    const transfer = TestBed.inject(DashboardTransfer);
    const store = TestBed.inject(QueryStore);
    const file = structuredClone(transfer.export('2')!);
    const imported = file.queries[0];
    const original = store.find(imported.id)!.name;
    imported.name = 'Version du fichier';

    const id = transfer.import(JSON.stringify(file))!;

    expect(store.find(imported.id)!.name).toBe(original);
    const used = TestBed.inject(DashboardDataService).getDashboard(id)!.widgets.map((w) => store.find(w.queryId)?.name);
    expect(used).toContain('Version du fichier');
  });

  it('refuse un fichier illisible ou incomplet', () => {
    const file = TestBed.inject(DashboardTransfer).export('2')!;
    // `any` voulu : le test écrit exprès des valeurs que le type interdit, pour vérifier qu'elles sont refusées
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const broken = (change: (f: any) => void) => {
      const copy = structuredClone(file);
      change(copy);
      return parseDashboardFile(JSON.stringify(copy));
    };
    expect(parseDashboardFile('pas du JSON')).toBeNull();
    expect(parseDashboardFile('{"a":1}')).toBeNull();
    expect(broken((f) => (f.dashboard.widgets[0].kind = 'inconnu'))).toBeNull();
    expect(broken((f) => (f.dashboard.widgets[0].width = -3))).toBeNull();
    expect(broken((f) => (f.queries[0].sourceIds = ['source-inconnue']))).toBeNull();
    expect(broken((f) => (f.dashboard.widgets[0].options = { icon: 'inconnue' }))).toBeNull();
    expect(broken((f) => (f.dashboard.widgets[0].options = { background: 'url(https://x.tn/a.png)' }))).toBeNull();
    expect(broken((f) => (f.dashboard.widgets[0].options = { icon: 'wallet', background: '#eff6ff', min: 0 }))).not.toBeNull();
    expect(broken(() => {})).not.toBeNull();
  });
});
