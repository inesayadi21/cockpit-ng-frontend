import { DataQuery } from '../models/query';
import { DEMO_QUERIES } from './demo-data';
import {
  chartMatrix, chartPoints, displayTable, evaluateFormula, periodLabel, resultTable, TimeUnit,
} from './query-engine';

const demo = (id: string) => DEMO_QUERIES.find((q) => q.id === id)!;

describe('Moteur de requêtes', () => {
  it('ne garde que les factures validées et les classe dans l’ordre des mois', () => {
    const points = chartPoints(demo('q-ca-mensuel'));
    // Avril est « En attente » : la condition de la requête l'exclut
    expect(points.map((p) => p.label)).toEqual(['Jan', 'Fév', 'Mar', 'Mai', 'Juin', 'Juil']);
    expect(points.reduce((s, p) => s + p.value, 0)).toBe(1203000);
  });

  it('additionne les valeurs d’un même groupe', () => {
    const commerce = chartPoints(demo('q-repartition')).find((p) => p.label === 'Commerce');
    expect(commerce?.value).toBe(428000 + 187000);
  });

  it('applique un filtre de période', () => {
    const filter = { fieldId: 'f-date', operator: 'between' as const, value: '2026-04-01,2026-06-30' };
    expect(chartPoints(demo('q-ca-mensuel'), [filter]).map((p) => p.label)).toEqual(['Mai', 'Juin']);
  });

  it('compare les dates et les nombres écrits à la française', () => {
    const after = { fieldId: 'f-date', operator: 'gt' as const, value: '2026-05-31' };
    expect(chartPoints(demo('q-ca-mensuel'), [after]).map((p) => p.label)).toEqual(['Juin', 'Juil']);
    const above = { fieldId: 'f-montant', operator: 'gt' as const, value: '200 000,50' };
    expect(chartPoints(demo('q-ca-mensuel'), [above]).map((p) => p.label)).toEqual(['Mar', 'Mai', 'Juin']);
  });

  it('ignore un filtre portant sur un champ absent de la requête', () => {
    const filter = { fieldId: 'f-statut', operator: 'eq' as const, value: 'Annulée' };
    expect(chartPoints(demo('q-encours'), [filter]).length).toBe(5);
  });

  it('joint trois sources et calcule un solde', () => {
    const { rows } = displayTable(demo('q-ca-encaissements'));
    const row = rows.find((r) => r['f-num'] === 'FAC-2601');
    expect(row?.['c-secteur']).toBe('Commerce');
    expect(row?.['Solde à encaisser']).toBe(32000);
    // Relation « gauche » : une facture sans paiement reste présente
    expect(rows.find((r) => r['f-num'] === 'FAC-2604')?.['Solde à encaisser']).toBe(176000);
  });

  it('croise deux catégories sans perdre de montant', () => {
    const { labels, series, values } = chartMatrix(demo('q-ca-mensuel'));
    expect(series).toContain('STE Medina');
    expect(values[labels.indexOf('Jan')][series.indexOf('STE Medina')]).toBe(182000);
    expect(values.flat().reduce((a, b) => a + b, 0)).toBe(1203000);
  });

  it('trie sur le résultat agrégé puis limite le nombre de lignes', () => {
    const query: DataQuery = {
      ...demo('q-repartition'),
      sort: { fieldId: 'agg', direction: 'desc' },
      rowLimit: 1,
    };
    expect(resultTable(query).rows).toEqual([{ 'c-secteur': 'Commerce', agg: 615000 }]);
    expect(chartPoints(query)).toEqual([{ label: 'Commerce', value: 615000 }]);
  });

  it('calcule les formules et refuse tout ce qui n’en est pas une', () => {
    expect(evaluateFormula('(f-montant - p-montant) * 2', { 'f-montant': 10, 'p-montant': 4 })).toBe(12);
    expect(evaluateFormula('2 + 3 * 4', {})).toBe(14);
    expect(evaluateFormula('1 / 0', {})).toBeNull();
    expect(evaluateFormula('alert("x")', {})).toBeNull();
    expect(evaluateFormula('2 +', {})).toBeNull();
  });

  it('regroupe par période, dans l’ordre du temps', () => {
    expect(['day', 'week', 'month', 'quarter', 'year'].map((u) => periodLabel('2026-01-04', u as TimeUnit))).toEqual([
      '04/01/2026', '29/12/2025', 'Jan 2026', 'T1 2026', '2026',
    ]);
    expect(periodLabel('', 'month')).toBeNull();

    const query = { ...demo('q-ca-mensuel'), selectedFieldIds: ['f-date', 'f-client', 'f-montant'], groupByFieldIds: [] };
    const months = chartPoints(query, [], { timeUnit: 'month' });
    expect(months[0].label).toBe('Jan 2026');
    const total = (unit: TimeUnit) => chartPoints(query, [], { timeUnit: unit }).reduce((s, p) => s + p.value, 0);
    expect(total('year')).toBe(1203000);
    expect(total('week')).toBe(1203000);
  });

  it('fait une série par champ numérique', () => {
    const { series, values } = chartMatrix(demo('q-ca-encaissements'), [], { series: 'measures' });
    expect(series).toEqual(['Montant TTC', 'Montant payé', 'Solde à encaisser']);
    for (const [ttc, paid, rest] of values) expect(rest).toBe(ttc - paid);
  });
});
