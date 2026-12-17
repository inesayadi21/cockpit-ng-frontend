import { signal } from '@angular/core';

/**
 * Thème clair ou sombre. Les couleurs sont dans `styles.css` (variables `--c-…`), écrites une fois pour les deux
 * thèmes avec `light-dark(clair, sombre)`. Ici, on dit seulement au navigateur lequel utiliser.
 * Tant que l'utilisateur n'a rien choisi, on suit le réglage de son ordinateur.
 */
export type Theme = 'light' | 'dark';

const KEY = 'cockpitng.theme';

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* stockage indisponible : on suit l'ordinateur */
  }
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const theme = signal<Theme>(initialTheme());

/** À appeler avant d'afficher l'application. */
export function applyTheme(): void {
  document.documentElement.style.colorScheme = theme();
}

export function toggleTheme(): void {
  theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
  applyTheme();
  try {
    localStorage.setItem(KEY, theme());
  } catch {
    /* le choix vaudra pour cette visite */
  }
}

/** Couleur choisie par l'utilisateur ou couleur de graphique : éclaircie sur fond sombre pour rester lisible. */
export function onTheme(color: string): string;
export function onTheme(color: string | undefined): string | undefined;
export function onTheme(color: string | undefined): string | undefined {
  return color && `light-dark(${color}, color-mix(in srgb, ${color} 65%, white))`;
}

/** Fonds proposés pour un widget (des pastels) et leur équivalent sombre. */
const DARK_BACKGROUNDS: Record<string, string> = {
  '#f1f5f9': '#262c36', '#eff6ff': '#1b2a45', '#f0fdf4': '#16301f', '#fffbeb': '#352a10', '#fef2f2': '#3c1d20',
};

export function widgetBackground(color: string | undefined): string | undefined {
  return color && `light-dark(${color}, ${DARK_BACKGROUNDS[color] ?? `color-mix(in srgb, ${color} 15%, #1a1f27)`})`;
}
