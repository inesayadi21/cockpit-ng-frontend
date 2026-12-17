import { signal } from '@angular/core';

/** Action tracée (cahier §11.3). `event` est un texte français, traduit à l'affichage. */
export interface AuditEntry {
  event: string;
  detail: string;
  at: string;
}

const KEY = 'cockpitng.audit.v1';
const MAX = 200;

function load(): AuditEntry[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((e) => typeof e?.event === 'string' && typeof e.at === 'string') : [];
  } catch {
    return [];
  }
}

const entries = signal<AuditEntry[]>(load());
export const auditLog = entries.asReadonly();

/**
 * Ajoute une ligne au journal, la plus récente en premier.
 * TODO : à envoyer au backend. Ici, chacun peut effacer son navigateur : ce n'est pas encore une preuve.
 */
export function audit(event: string, detail: string): void {
  entries.update((list) => [{ event, detail, at: new Date().toISOString() }, ...list].slice(0, MAX));
  try {
    localStorage.setItem(KEY, JSON.stringify(entries()));
  } catch {
    /* stockage plein : le journal reste visible jusqu'au rechargement */
  }
}
