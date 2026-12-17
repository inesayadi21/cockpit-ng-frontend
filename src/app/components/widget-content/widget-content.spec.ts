import { levelColor } from './widget-content';

describe('Seuils de couleur', () => {
  const GREEN = '#15803d', ORANGE = '#b45309', RED = '#dc2626';

  it('vert au-dessus du seuil, orange entre les deux, rouge en dessous', () => {
    expect([80, 60, 20].map((v) => levelColor(v, 80, 50))).toEqual([GREEN, ORANGE, RED]);
  });

  it('s’inverse quand une petite valeur est meilleure (ex. encours)', () => {
    expect([10, 30, 90].map((v) => levelColor(v, 20, 50))).toEqual([GREEN, ORANGE, RED]);
  });

  it('ne change rien sans seuil', () => {
    expect(levelColor(10)).toBeUndefined();
  });
});
