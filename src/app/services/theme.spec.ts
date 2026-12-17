import { onTheme, theme, toggleTheme, widgetBackground } from './theme';

describe('Thème', () => {
  it('bascule, s’applique à la page et retient le choix', () => {
    const before = theme();
    toggleTheme();
    expect(theme()).not.toBe(before);
    expect(localStorage.getItem('cockpitng.theme')).toBe(theme());
    toggleTheme();
    expect(theme()).toBe(before);
  });

  it('garde la couleur choisie en clair et ne touche pas à une couleur absente', () => {
    expect(onTheme('#2563eb')).toContain('light-dark(#2563eb,');
    expect(onTheme(undefined)).toBeUndefined();
    expect(widgetBackground('#eff6ff')).toBe('light-dark(#eff6ff, #1b2a45)');
  });
});
