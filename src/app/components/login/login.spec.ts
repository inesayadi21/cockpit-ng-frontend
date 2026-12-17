import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Login } from './login';
import { state } from '../../services/api';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let component: Login;
  const event = new Event('submit');

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Login] }).compileComponents();
    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    vi.spyOn(component, 'retry').mockImplementation(() => {});
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    state.set('ready');
  });

  const answer = (...statuses: number[]) => {
    const fetch = vi.fn(async () => new Response(null, { status: statuses.shift() ?? 200 }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };
  const alert = () => {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('[role=alert]')?.textContent.trim();
  };

  it('recharge l’application quand la connexion réussit', async () => {
    answer(204);
    await component.submit(event, ' ines ', 'bon');
    expect(component.retry).toHaveBeenCalled();
  });

  it('explique un refus, puis un blocage après trop d’essais', async () => {
    answer(401, 429);
    await component.submit(event, 'ines', 'faux');
    expect(alert()).toBe('Identifiant ou mot de passe incorrect.');
    await component.submit(event, 'ines', 'faux');
    expect(alert()).toBe('Trop de tentatives pour cet identifiant. Réessayez dans 5 minutes.');
    expect(component.busy()).toBe(false);
  });

  it('ignore un double clic pendant l’envoi', async () => {
    const fetch = answer(401);
    const first = component.submit(event, 'ines', 'faux');
    await component.submit(event, 'ines', 'faux');
    await first;
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('refuse deux mots de passe différents sans rien envoyer', async () => {
    const fetch = answer();
    component.switchTo('signup');
    await component.register(event, 'leila', 'Leila', 'motdepasse-8', 'autre-mot');
    expect(fetch).not.toHaveBeenCalled();
    expect(alert()).toBe('Les deux mots de passe ne sont pas identiques.');
  });

  it('crée le compte puis connecte la personne', async () => {
    const fetch = answer(201, 204);
    component.switchTo('signup');
    await component.register(event, 'leila', 'Leila Mansour', 'motdepasse-8', 'motdepasse-8');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(component.retry).toHaveBeenCalled();
  });

  it('place le focus dans le nouveau formulaire quand on change de mode', async () => {
    document.body.appendChild(fixture.nativeElement);
    component.switchTo('signup');
    await fixture.whenStable();
    expect(document.activeElement?.getAttribute('name')).toBe('username');
    expect(fixture.nativeElement.querySelector('input[name=name]')).not.toBeNull();
    fixture.nativeElement.remove();
  });

  it('explique un nom déjà pris', async () => {
    answer(409);
    component.switchTo('signup');
    await component.register(event, 'ines', 'Ines', 'motdepasse-8', 'motdepasse-8');
    expect(alert()).toBe('Cet identifiant ou ce nom est déjà utilisé. Choisissez-en un autre.');
  });
});
