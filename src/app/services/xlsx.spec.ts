import { buildXlsx, columnName, csvCell } from './xlsx';

describe('Export Excel', () => {
  it('neutralise les formules dans le CSV, tabulation et retour chariot compris', () => {
    for (const start of ['=', '+', '-', '@', '\t', '\r']) {
      expect(csvCell(start + 'SOMME(A1)')).toBe(`"'${start}SOMME(A1)"`);
    }
    expect(csvCell('Tunis')).toBe('"Tunis"');
    expect(csvCell('dit "oui"')).toBe('"dit ""oui"""');
  });

  it('nomme les colonnes comme Excel', () => {
    expect([0, 25, 26, 51, 52, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA', 'AAA']);
  });

  it('garde les types et protège le XML', () => {
    const file = buildXlsx('Ventes / région', {
      cols: [
        { id: 'a', label: 'Client & Cie', type: 'text' },
        { id: 'b', label: 'Montant', type: 'amount' },
        { id: 'c', label: 'Date', type: 'date' },
      ],
      rows: [{ a: '=1+1 <b>', b: 1500.5, c: '2026-01-01' }],
    });
    const text = new TextDecoder().decode(file);
    expect(text.startsWith('PK')).toBe(true);
    expect(text).toContain('Client &amp; Cie');
    expect(text).toContain('=1+1 &lt;b&gt;</t>'); // du texte, pas une formule
    expect(text).toContain('<v>1500.5</v>');
    expect(text).toContain('<v>46023</v>'); // 01/01/2026 pour Excel
    expect(text).toContain('name="Ventes   région"');
  });
});
