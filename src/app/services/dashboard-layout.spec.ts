import { GridBox, resolveCollisions } from './dashboard-layout';

const box = (id: string, col: number, row: number, width = 6, height = 3): GridBox => ({ id, col, row, width, height });

describe('Placement des widgets', () => {
  it('laisse sa place au widget déplacé et décale celui qu’il recouvre', () => {
    const [a, b] = resolveCollisions([box('a', 1, 1), box('b', 1, 1)], 12, 'b');
    expect(b).toEqual(box('b', 1, 1));
    expect(a).toEqual(box('a', 7, 1));
  });

  it('réorganise les widgets quand la grille rétrécit', () => {
    const result = resolveCollisions([box('a', 1, 1), box('b', 7, 1)], 4);
    expect(result).toEqual([box('a', 1, 1, 4), box('b', 1, 4, 4)]);
  });
});
