import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { IonicModule } from '@ionic/angular';

import { LeaseClient } from '../../models/lease-client.model';
import { YearSummary } from '../../models/leaseboard.model';
import { LeaseboardComponent } from './leaseboard.component';

describe('LeaseboardComponent', () => {
  let component: LeaseboardComponent;
  let fixture: ComponentFixture<LeaseboardComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [LeaseboardComponent],
      imports: [IonicModule.forRoot()],
    }).compileComponents();

    fixture = TestBed.createComponent(LeaseboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should clamp pending amount and progress percentage', () => {
    const partial: YearSummary = {
      year: 2025,
      totalAcres: 2,
      totalClients: 2,
      receivedAmount: 30000,
      expectedAmount: 60000,
      pendingClients: [{ name: 'Client A', acres: 1, expectedAmount: 30000 }],
    };
    const overpaid: YearSummary = {
      year: 2024,
      totalAcres: 1,
      totalClients: 1,
      receivedAmount: 35000,
      expectedAmount: 30000,
      pendingClients: [],
    };
    const empty: YearSummary = {
      year: 2023,
      totalAcres: 0,
      totalClients: 0,
      receivedAmount: 0,
      expectedAmount: 0,
      pendingClients: [],
    };

    expect(component.getPendingAmount(partial)).toBe(30000);
    expect(component.getProgressPercent(partial)).toBe(50);

    expect(component.getPendingAmount(overpaid)).toBe(0);
    expect(component.getProgressPercent(overpaid)).toBe(100);

    expect(component.getPendingAmount(empty)).toBe(0);
    expect(component.getProgressPercent(empty)).toBe(0);
  });

  it('should render empty state when leaseClients is empty', () => {
    component.leaseClients = [];
    component.ngOnChanges({
      leaseClients: new SimpleChange(null, [], true),
    });
    fixture.detectChanges();

    expect(component.isLoading).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('No lease clients added yet.');
  });

  it('should render yearly summary rows and pending client breakdown', () => {
    const clients: LeaseClient[] = [
      {
        id: 1,
        name: 'Ramesh Kumar',
        acres: 1.5,
        lastPaidYear: 2024,
        endDate: '2026-07-01',
        transactions: [],
        closedTrans: [],
        notes: '',
      },
    ];
    component.leaseClients = clients;
    component.ngOnChanges({
      leaseClients: new SimpleChange(null, clients, true),
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Ramesh Kumar');
    expect(text).toContain('1.5 Acres');
    expect(text).toContain('Pending:');
  });

  it('should hide years with no records and paginate older/newer records', () => {
    let baseYear = new Date().getFullYear();
    if (new Date() < new Date(baseYear, 6, 1)) {
      baseYear--;
    }

    const makeTrans = (year: number) => ({
      year,
      principal: 60000,
      amountPerAcre: 30000,
      acres: 2,
      interestRate: 0,
      startDate: `${year}-07-01`,
      endDate: `${year + 1}-07-01`,
      timePeriod: { d: 0, m: 0, y: 1, tm: 12 },
      interest: 0,
      totalAmount: 60000,
    });

    const clients: LeaseClient[] = [
      {
        id: 1,
        name: 'Ramesh Kumar',
        acres: 2,
        lastPaidYear: baseYear,
        endDate: `${baseYear + 1}-07-01`,
        transactions: [],
        // baseYear - 1 and baseYear - 3 have no records and should be hidden
        closedTrans: [
          makeTrans(baseYear),
          makeTrans(baseYear - 2),
          makeTrans(baseYear - 4),
          makeTrans(baseYear - 5),
        ],
        notes: '',
      },
    ];

    component.leaseClients = clients;
    component.ngOnChanges({
      leaseClients: new SimpleChange(null, clients, true),
    });
    fixture.detectChanges();

    expect(component.yearlySummaries.map((s) => s.year)).toEqual([
      baseYear,
      baseYear - 2,
      baseYear - 4,
    ]);
    expect(component.canShowOlderYears).toBeTrue();
    expect(component.canShowNewerYears).toBeFalse();

    component.showOlderYears();
    fixture.detectChanges();

    expect(component.yearlySummaries.map((s) => s.year)).toEqual([
      baseYear - 5,
    ]);
    expect(component.canShowOlderYears).toBeFalse();
    expect(component.canShowNewerYears).toBeTrue();

    component.showNewerYears();
    fixture.detectChanges();

    expect(component.yearlySummaries.map((s) => s.year)).toEqual([
      baseYear,
      baseYear - 2,
      baseYear - 4,
    ]);
    expect(component.canShowNewerYears).toBeFalse();
  });
});
