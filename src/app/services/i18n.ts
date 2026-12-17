import { Pipe, PipeTransform } from '@angular/core';

/**
 * Traduction de l'interface. Le texte français EST la clé : `t('Enregistrer')`.
 * Une phrase sans traduction s'affiche donc en français, jamais vide.
 *
 * Seule l'interface est traduite : les noms de tableaux de bord, de champs et les données
 * restent tels que l'utilisateur les a saisis.
 *
 * La langue est lue une seule fois, au démarrage ; en changer recharge la page.
 */
export type Language = 'fr' | 'en' | 'ar';

/** Chaque langue est écrite dans sa propre langue, pour être reconnue par ceux qui la parlent. */
export const LANGUAGES: { id: Language; label: string }[] = [
  { id: 'fr', label: 'Français' },
  { id: 'en', label: 'English' },
  { id: 'ar', label: 'العربية' },
];

const KEY = 'cockpitng.language';
let dictionary: Record<string, string> = {};

function readLanguage(): Language {
  try {
    const saved = localStorage.getItem(KEY);
    return LANGUAGES.find((l) => l.id === saved)?.id ?? 'fr';
  } catch {
    return 'fr';
  }
}

export const language: Language = readLanguage();
/** 1 de gauche à droite, -1 de droite à gauche : pour les gestes horizontaux. */
export const direction: number = language === 'ar' ? -1 : 1;

/** À appeler avant d'afficher l'application. Un dictionnaire n'est téléchargé que s'il sert. */
export async function loadLanguage(): Promise<void> {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  if (language === 'ar') dictionary = (await import('./i18n-ar')).AR;
  if (language === 'en') dictionary = (await import('./i18n-en')).EN;
}

export function setLanguage(next: Language): void {
  if (next === language) return;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    return;
  }
  location.reload();
}

/** `t('Supprimer « {0} » ?', nom)` : {0}, {1}… sont remplacés par les valeurs données. */
export function t(text: string, ...values: (string | number)[]): string {
  return (dictionary[text] ?? text).replace(/\{(\d)\}/g, (_, i) => String(values[+i] ?? ''));
}

/** « 1 widget », « 3 widgets ». L'arabe garde le mot au singulier : ses pluriels ne sont pas gérés. */
export function plural(n: number, word: string): string {
  return `${n} ${t(word)}${language !== 'ar' && n > 1 ? 's' : ''}`;
}

@Pipe({ name: 't' })
export class TranslatePipe implements PipeTransform {
  transform(text: string | null | undefined, ...values: (string | number)[]): string {
    return text ? t(text, ...values) : '';
  }
}

@Pipe({ name: 'plural' })
export class PluralPipe implements PipeTransform {
  transform(n: number, word: string): string {
    return plural(n, word);
  }
}
