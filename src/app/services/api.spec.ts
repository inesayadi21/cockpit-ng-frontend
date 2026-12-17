import { login, problem, send, signup } from './api';

/** Faux serveur : chaque appel à fetch reçoit la réponse suivante de la liste. */
function server(...answers: (number | 'panne')[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const answer = answers.shift() ?? 200;
    if (answer === 'panne') throw new TypeError('Failed to fetch');
    return new Response(answer === 204 ? null : '{}', { status: answer });
  }));
  return calls;
}

describe('Lien avec le serveur', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    problem.set('');
    document.cookie = 'XSRF-TOKEN=; max-age=0';
  });

  it('traduit chaque réponse de connexion', async () => {
    server(204, 401, 429, 500, 'panne');
    expect(await login('ines', 'bon')).toBe('ok');
    expect(await login('ines', 'faux')).toBe('refused');
    expect(await login('ines', 'faux')).toBe('blocked');
    expect(await login('ines', 'bon')).toBe('down');
    expect(await login('ines', 'bon')).toBe('down');
  });

  it('envoie le jeton anti-CSRF et le formulaire de connexion', async () => {
    document.cookie = 'XSRF-TOKEN=jeton%2Bsecret';
    const calls = server(204);
    await login('ines', 'mot de passe');
    expect(calls[0].url).toBe('/api/login');
    expect((calls[0].init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('jeton+secret');
    expect(String(calls[0].init.body)).toBe('username=ines&password=mot+de+passe');
  });

  it('traduit chaque réponse de création de compte', async () => {
    server(201, 409, 400, 429, 503);
    expect(await signup('leila', 'Leila', 'motdepasse-8')).toBe('ok');
    expect(await signup('ines', 'Ines', 'motdepasse-8')).toBe('taken');
    expect(await signup('ab', 'Ab', 'court')).toBe('invalid');
    expect(await signup('robot', 'Robot', 'motdepasse-8')).toBe('busy');
    expect(await signup('leila', 'Leila', 'motdepasse-8')).toBe('down');
  });

  it('envoie les modifications une par une, dans l’ordre des clics', async () => {
    const order: string[] = [];
    let release!: () => void;
    const first = new Promise<void>((resolve) => (release = resolve));
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      order.push('début ' + url);
      if (url.endsWith('/1')) await first;
      order.push('fin ' + url);
      return new Response('{}', { status: 200 });
    }));
    const a = send('PUT', '/queries/1', () => ({}));
    const b = send('PUT', '/dashboards/2', () => ({}));
    await Promise.resolve();
    release();
    await Promise.all([a, b]);
    // Le tableau de bord ne part qu'une fois la requête enregistrée
    expect(order).toEqual(['début /api/queries/1', 'fin /api/queries/1', 'début /api/dashboards/2', 'fin /api/dashboards/2']);
  });

  it('prévient l’utilisateur quand une modification est refusée', async () => {
    server(409);
    expect(await send('PUT', '/dashboards/2', () => ({}))).toBeNull();
    expect(problem()).toContain('Quelqu’un d’autre a modifié cet élément');
  });
});
