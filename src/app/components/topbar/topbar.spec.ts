import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideRouter } from '@angular/router';
import { Topbar } from './topbar';

describe('Topbar', () => {
  let component: Topbar;
  let fixture: ComponentFixture<Topbar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Topbar],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Topbar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('trouve tableaux de bord et requêtes, avec ou sans accents', () => {
    expect(component.results()).toBeNull();
    component.search.set('TRESORERIE');
    expect(component.results()!.dashboards.map((d) => d.name)).toEqual(['Suivi de trésorerie']);
    component.search.set('encaissements');
    expect(component.results()!.queries.map((q) => q.id)).toContain('q-ca-encaissements');
  });
});
