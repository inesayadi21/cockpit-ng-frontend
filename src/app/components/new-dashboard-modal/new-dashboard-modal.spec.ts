import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NewDashboardModal } from './new-dashboard-modal';

describe('NewDashboardModal', () => {
  let fixture: ComponentFixture<NewDashboardModal>;
  let component: NewDashboardModal;
  let closed: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [NewDashboardModal] }).compileComponents();
    fixture = TestBed.createComponent(NewDashboardModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    closed = 0;
    component.closed.subscribe(() => closed++);
    await fixture.whenStable();
  });

  const $ = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;

  it('choisit un modèle d’un clic sur sa carte, sans fermer la fenêtre', async () => {
    // Piège évité : une expression de clic qui vaut false fait annuler le clic par Angular
    const cards = fixture.nativeElement.querySelectorAll('.template-card') as NodeListOf<HTMLElement>;
    cards[2].click();
    await fixture.whenStable();
    expect(component.selectedTemplate).toBe('sales');
    expect(closed).toBe(0);
  });

  it('se ferme sur le fond ou avec Échap, pas sur un clic dans la fenêtre', () => {
    $('.modal-body').click();
    expect(closed).toBe(0);
    $('.modal-overlay').click();
    expect(closed).toBe(1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(2);
  });

  it('donne un nom à chaque couleur et à la croix', () => {
    const names = [...fixture.nativeElement.querySelectorAll('.color-dot')].map((b) => (b as HTMLElement).getAttribute('aria-label'));
    expect(names).toEqual(['Bleu', 'Vert', 'Orange', 'Violet', 'Rouge', 'Turquoise']);
    expect($('.close-btn').getAttribute('aria-label')).toBe('Fermer');
  });
});
