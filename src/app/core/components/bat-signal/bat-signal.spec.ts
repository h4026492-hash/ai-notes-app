import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BatSignal } from './bat-signal';

describe('BatSignal', () => {
  let component: BatSignal;
  let fixture: ComponentFixture<BatSignal>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BatSignal]
    })
    .compileComponents();

    fixture = TestBed.createComponent(BatSignal);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
