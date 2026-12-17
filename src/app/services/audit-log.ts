import { signal } from '@angular/core';
import { get, online, problem, send } from './api';

/** Action tracée (cahier §11.3). `event` est un texte français, traduit à l'affichage. */
export interface AuditEntry {
  event: string;
  detail: string;
  /** Donné par le serveur ; absent = moi */
  author?: string;
  at: string;
}

const KEY = 'cockpitng.audit.v1';
const MAX = 200;

function load(): AuditEntry[] {
  if (online) return [];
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
 * Avec le serveur, c'est lui qui écrit le journal : il ne manque que les exports, faits dans le navigateur.
 * Sans serveur, chacun peut effacer son navigateur : ce n'est pas une preuve.
 */
export function audit(event: string, detail: string): void {
  if (online) {
    if (event === 'Export de données') send('POST', '/audit', () => ({ event, detail }));
    return;
  }
  entries.update((list) => [{ event, detail, at: new Date().toISOString() }, ...list].slice(0, MAX));
  try {
    localStorage.setItem(KEY, JSON.stringify(entries()));
  } catch {
    /* stockage plein : le journal reste visible jusqu'au rechargement */
  }
}

/** Relit le journal du serveur ; sans serveur, ne fait rien. */
export async function loadAudit(): Promise<void> {
  if (!online) return;
  try {
    entries.set(await get<AuditEntry[]>('/audit'));
  } catch {
    problem.set('Le journal n’a pas pu être chargé.');
  }
}
