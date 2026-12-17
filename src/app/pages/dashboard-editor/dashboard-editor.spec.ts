import { ComponentFixture, TestBed } from '@angular/core/testing';

import { appConfig } from '../../app.config';
import { DashboardEditor } from './dashboard-editor';

describe('DashboardEditor', () => {
  let component: DashboardEditor;
  let fixture: ComponentFixture<DashboardEditor>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardEditor],
      providers: appConfig.providers,
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardEditor);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
