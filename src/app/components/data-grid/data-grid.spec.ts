import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Table } from '../../services/query-engine';
import { DataGrid } from './data-grid';

const TABLE: Table = {
  cols: [{ id: 'ville', label: 'Ville', type: 'text' }, { id: 'ca', label: 'CA', type: 'number' }],
  rows: [{ ville: 'Tunis', ca: 5 }, { ville: 'Sfax', ca: 1 }, { ville: 'Tunis', ca: 2 }],
};

describe('DataGrid', () => {
  let fixture: ComponentFixture<DataGrid>;
  const grid = () => fixture.componentInstance;

  beforeEach(() => {
    fixture = TestBed.createComponent(DataGrid);
    fixture.componentRef.setInput('table', TABLE);
  });

  it('met un sous-total à la fin de chaque groupe, même quand on trie', () => {
    fixture.componentRef.setInput('subtotalBy', 'ville');
    grid().sortBy('ca');
    expect(grid().lines().map((l) => [l.row['ville'], l.row['ca'], l.subtotal?.[1] ?? ''])).toEqual([
      ['Sfax', 1, '1'], ['Tunis', 2, ''], ['Tunis', 5, '7'],
    ]);
  });

  it('ignore une colonne de regroupement qui n’existe plus', () => {
    fixture.componentRef.setInput('subtotalBy', 'disparue');
    expect(grid().lines().every((l) => l.subtotal === null)).toBe(true);
  });

  it('applique la première règle : couleur, icône ou gras', () => {
    const rule = { columnId: 'ca', operator: 'gt' as const, level: 'bad' as const };
    fixture.componentRef.setInput('rules', [{ ...rule, value: '4', look: 'icon' }, { ...rule, value: '1' }]);
    expect(grid().mark(TABLE.rows[0], 'ca')).toEqual({ css: 'mark-bad', icon: '✕' });
    expect(grid().mark(TABLE.rows[2], 'ca')).toEqual({ css: 'bad', icon: '' });
    expect(grid().mark(TABLE.rows[1], 'ca')).toEqual({ css: '', icon: '' });
  });
});
