import { signal } from '@angular/core';
import { DataQuery } from '../models/query';
// `import type` : seulement des types, effacés à la compilation (pas de dépendance circulaire au chargement)
import type { DashboardConfig, DashboardMeta } from './dashboard-data';

/**
 * Lien avec le backend. Sans lui (`npm start`), l'application garde tout dans le navigateur ;
 * avec lui (`npm run start:api`), les services lisent et écrivent par ici.
 */
declare const COCKPIT_API: boolean | undefined;
export const online = typeof COCKPIT_API !== 'undefined' && COCKPIT_API === true;

export interface Account {
  id: string;
  name: string;
  team: string | null;
  admin: boolean;
}

export interface Notice {
  dashboardId: string;
  name: string;
  owner: string;
  role: 'Lecture' | 'Édition';
  seen: boolean;
  at: string;
}

/** 'down' : le serveur ne répond pas. */
export const state = signal<'ready' | 'login' | 'down'>('ready');
export const account = signal<Account | null>(null);
export const notices = signal<Notice[]>([]);
export const directory = signal<string[]>([]);
/** Dernier enregistrement refusé, en français (traduit à l'affichage) ; '' = tout va bien */
export const problem = signal('');

/** Ce que le serveur a donné au démarrage : les services le lisent à leur création. */
export const initial: { dashboards: ServerDashboard[] } = { dashboards: [] };
/** Requêtes du serveur ; QueryStore utilise directement ce signal. */
export const serverQueries = signal<DataQuery[]>([]);

/** Un tableau de bord tel que le serveur l'envoie */
export interface ServerDashboard {
  meta: DashboardMeta;
  config: DashboardConfig;
}

class ApiError extends Error {
  constructor(readonly status: number) {
    super('HTTP ' + status);
  }
}

/** `T` : la forme de réponse attendue. Le serveur est le nôtre, on lui fait confiance sur ce point. */
async function request<T = unknown>(method: string, path: string, body?: BodyInit, type?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (type) headers['Content-Type'] = type;
  // Jeton anti-CSRF : donné par le serveur dans un cookie, à lui rendre à chaque écriture
  const token = /(?:^|; )XSRF-TOKEN=([^;]+)/.exec(document.cookie)?.[1];
  if (method !== 'GET' && token) headers['X-XSRF-TOKEN'] = decodeURIComponent(token);
  const response = await fetch('/api' + path, { method, headers, body });
  if (!response.ok) throw new ApiError(response.status);
  const text = await response.text();
  return (text ? JSON.parse(text) : true) as T;
}

export const get = <T = unknown>(path: string) => request<T>('GET', path);

/** À appeler avant d'afficher l'application. */
export async function connect(): Promise<void> {
  if (!online) return;
  try {
    account.set(await get<Account>('/me'));
    const [dashboards, queries, people, news] = await Promise.all([
      get<ServerDashboard[]>('/dashboards'),
      get<DataQuery[]>('/queries'),
      get<string[]>('/directory'),
      get<Notice[]>('/notifications'),
    ]);
    initial.dashboards = dashboards;
    serverQueries.set(queries);
    directory.set(people);
    notices.set(news);
  } catch (error) {
    state.set(error instanceof ApiError && error.status === 401 ? 'login' : 'down');
  }
}

/** Connexion : 'ok', 'refused' (mauvais identifiants) ou 'down'. */
/** 'blocked' : trop de mots de passe faux pour cet identifiant, le serveur le bloque quelques minutes. */
export async function login(username: string, password: string): Promise<'ok' | 'refused' | 'blocked' | 'down'> {
  try {
    await request('POST', '/login', new URLSearchParams({ username, password }));
    return 'ok';
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    return status === 401 ? 'refused' : status === 429 ? 'blocked' : 'down';
  }
}

/**
 * Création de compte : 'ok', 'taken' (identifiant ou nom déjà pris), 'invalid' (refusé par les contrôles du serveur)
 * ou 'down'. Le serveur ne fait jamais confiance à ce que l'écran a vérifié : il recontrôle tout.
 */
export async function signup(username: string, name: string, password: string): Promise<'ok' | 'taken' | 'invalid' | 'busy' | 'down'> {
  try {
    await request('POST', '/signup', JSON.stringify({ username, name, password }), 'application/json');
    return 'ok';
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    return status === 409 ? 'taken' : status === 400 ? 'invalid' : status === 429 ? 'busy' : 'down';
  }
}

export async function logout(): Promise<void> {
  await queue;
  try {
    await request('POST', '/logout');
  } catch {
    problem.set('Le serveur ne répond pas : vous êtes encore connecté.');
    return;
  }
  location.assign('/');
}

// ---------- Écritures ----------

let queue: Promise<unknown> = Promise.resolve();
let sent = 0;

function explain(error: unknown): string {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 401) return 'Votre session a expiré. Rechargez la page pour vous reconnecter.';
  if (status === 403) return 'Vous n’avez plus le droit de faire cette modification. Elle n’a pas été enregistrée.';
  if (status === 404) return 'Cet élément n’existe plus sur le serveur. La modification n’a pas été enregistrée.';
  if (status === 409) return 'Quelqu’un d’autre a modifié cet élément, ou une limite est atteinte. Votre modification n’a pas été enregistrée.';
  if (status === 0 || status >= 500) return 'Le serveur ne répond pas. La dernière modification n’a pas été enregistrée.';
  return 'Le serveur a refusé la dernière modification. Elle n’a pas été enregistrée.';
}

/**
 * Envoie une modification. Elles partent une par une, dans l'ordre des clics : une requête doit exister
 * avant le tableau de bord qui l'utilise. `body` est calculé au moment de l'envoi.
 * Renvoie la réponse, ou null en cas d'échec (l'utilisateur est alors prévenu par un bandeau).
 */
export function send<T = unknown>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: () => unknown): Promise<T | null> {
  sent++;
  const result = queue.then(async () => {
    try {
      return await request<T>(method, path, body && JSON.stringify(body()), body && 'application/json');
    } catch (error) {
      problem.set(explain(error));
      return null;
    }
  });
  queue = result;
  return result;
}

/** Relit le serveur et renvoie les tableaux de bord ; null si un envoi est parti entre-temps (la réponse serait déjà périmée) ou en cas d'échec. */
export async function reload(): Promise<ServerDashboard[] | null> {
  await queue;
  const before = sent;
  try {
    const [dashboards, queries, news] = await Promise.all([
      get<ServerDashboard[]>('/dashboards'),
      get<DataQuery[]>('/queries'),
      get<Notice[]>('/notifications'),
    ]);
    if (before !== sent) return null;
    notices.set(news);
    serverQueries.set(queries);
    return dashboards;
  } catch {
    return null; // on garde l'affichage actuel ; la prochaine écriture signalera la panne
  }
}
