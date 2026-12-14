import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NewDashboardModal } from './new-dashboard-modal';

describe('NewDashboardModal', () => {
  let component: NewDashboardModal;
  let fixture: ComponentFixture<NewDashboardModal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NewDashboardModal],
    }).compileComponents();

    fixture = TestBed.createComponent(NewDashboardModal);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
