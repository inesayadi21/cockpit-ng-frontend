import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideRouter } from '@angular/router';
import { Queries } from './queries';

describe('Queries', () => {
  let component: Queries;
  let fixture: ComponentFixture<Queries>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Queries],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Queries);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
