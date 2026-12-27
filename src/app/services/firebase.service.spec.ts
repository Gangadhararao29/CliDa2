import { FirebaseService } from './firebase.service';

describe('FirebaseService - getModifiedData', () => {
  let service: FirebaseService;
  let dataBaseService: jasmine.SpyObj<any>;
  let commonService: jasmine.SpyObj<any>;
  let leaseService: jasmine.SpyObj<any>;
  let analyticsTrackingService: jasmine.SpyObj<any>;

  beforeEach(() => {
    dataBaseService = jasmine.createSpyObj('DataBaseService', [
      'getAllClientsData',
    ]);
    commonService = jasmine.createSpyObj('CommonService', [
      'getUserPreferences',
    ]);
    leaseService = jasmine.createSpyObj('LeaseService', ['getLeaseClients']);
    analyticsTrackingService = jasmine.createSpyObj(
      'AnalyticsTrackingService',
      ['trackUserLogin', 'trackUserLogout'],
    );

    commonService.getUserPreferences.and.returnValue({
      userPreferences: {},
      logs: [],
      calcLogs: [],
    });

    service = new FirebaseService(
      {} as any,
      {} as any,
      dataBaseService,
      commonService,
      leaseService,
      analyticsTrackingService,
    );
  });

  function setupData(
    localClients: any[],
    onlineClients: any[],
    localLeases: any[],
    onlineLeases: any[],
  ) {
    dataBaseService.getAllClientsData.and.resolveTo(localClients);
    leaseService.getLeaseClients.and.resolveTo(localLeases);
    spyOn(service, 'loadCloudData').and.resolveTo({
      clients: onlineClients,
      leases: onlineLeases,
      hasClientsDoc: true,
      hasLeasesDoc: true,
      userPreferences: {},
      logs: [],
      calcLogs: [],
    });
  }

  it('uploads when local timestamp is newer than cloud timestamp', async () => {
    setupData(
      [{ name: 'Alice', data: [], lastModifiedOn: 2000 }],
      [{ name: 'Alice', data: [], lastModifiedOn: 1000 }],
      [{ id: 1, endDate: '2025-07-01', lastPaidYear: 2024, lastModifiedOn: 2000 }],
      [{ id: 1, endDate: '2025-07-01', lastPaidYear: 2024, lastModifiedOn: 1000 }],
    );

    const payload = await service.getModifiedData(true, 'uid-1');

    expect(payload.updatedClients.length).toBe(1);
    expect(payload.updatedLeases.length).toBe(1);
  });

  it('skips when local timestamp is older than cloud timestamp', async () => {
    setupData(
      [{ name: 'Alice', data: [], lastModifiedOn: 1000 }],
      [{ name: 'Alice', data: [], lastModifiedOn: 2000 }],
      [{ id: 1, endDate: '2025-07-01', lastPaidYear: 2024, lastModifiedOn: 1000 }],
      [{ id: 1, endDate: '2025-07-01', lastPaidYear: 2024, lastModifiedOn: 2000 }],
    );

    const payload = await service.getModifiedData(true, 'uid-1');

    expect(payload.updatedClients.length).toBe(0);
    expect(payload.updatedLeases.length).toBe(0);
  });

  it('uploads when only local record has a timestamp', async () => {
    setupData(
      [{ name: 'Alice', data: [], lastModifiedOn: 1000 }],
      [{ name: 'Alice', data: [] }],
      [{ id: 1, endDate: '2025-07-01', lastPaidYear: 2024, lastModifiedOn: 1000 }],
      [{ id: 1, endDate: '2025-07-01', lastPaidYear: 2024 }],
    );

    const payload = await service.getModifiedData(true, 'uid-1');

    expect(payload.updatedClients.length).toBe(1);
    expect(payload.updatedLeases.length).toBe(1);
  });

  it('preserves cloud record when only cloud has a timestamp', async () => {
    setupData(
      [{ name: 'Alice', data: [{ principal: 100 }] }],
      [{ name: 'Alice', data: [{ principal: 200 }], lastModifiedOn: 2000 }],
      [{ id: 1, endDate: '2025-07-01', lastPaidYear: 2023 }],
      [{ id: 1, endDate: '2025-07-01', lastPaidYear: 2024, lastModifiedOn: 2000 }],
    );

    const payload = await service.getModifiedData(true, 'uid-1');

    expect(payload.updatedClients.length).toBe(0);
    expect(payload.updatedLeases.length).toBe(0);
  });

  it('compares record fields when neither record has a timestamp', async () => {
    setupData(
      [
        { name: 'Same', data: [{ principal: 100 }] },
        { name: 'Diff', data: [{ principal: 150 }] },
      ],
      [
        { name: 'Same', data: [{ principal: 100 }] },
        { name: 'Diff', data: [{ principal: 200 }] },
      ],
      [
        { id: 1, endDate: '2025-07-01', lastPaidYear: 2024 },
        { id: 2, endDate: '2025-07-01', lastPaidYear: 2023 },
      ],
      [
        { id: 1, endDate: '2025-07-01', lastPaidYear: 2024 },
        { id: 2, endDate: '2025-07-01', lastPaidYear: 2024 },
      ],
    );

    const payload = await service.getModifiedData(true, 'uid-1');

    expect(payload.updatedClients.map((c) => c.name)).toEqual(['Diff']);
    expect(payload.updatedLeases.map((l) => l.id)).toEqual([2]);
  });

  it('detects legacy lease changes in name, acres, notes, or closedTrans even when endDate and lastPaidYear match', async () => {
    setupData(
      [],
      [],
      [
        {
          id: 10,
          name: 'Renamed Farm',
          acres: 3,
          endDate: '2025-07-01',
          lastPaidYear: 2024,
          notes: 'updated note',
          transactions: [],
          closedTrans: [{ year: 2024, totalAmount: 5000 }],
        },
        {
          id: 11,
          name: 'Same Farm',
          acres: 2,
          endDate: '2025-07-01',
          lastPaidYear: 2024,
          notes: 'same',
          transactions: [],
          closedTrans: [],
        },
      ],
      [
        {
          id: 10,
          name: 'Original Farm',
          acres: 2,
          endDate: '2025-07-01',
          lastPaidYear: 2024,
          notes: '',
          transactions: [],
          closedTrans: [],
        },
        {
          id: 11,
          name: 'Same Farm',
          acres: 2,
          endDate: '2025-07-01',
          lastPaidYear: 2024,
          notes: 'same',
          transactions: [],
          closedTrans: [],
        },
      ],
    );

    const payload = await service.getModifiedData(true, 'uid-1');

    expect(payload.updatedLeases.map((l) => l.id)).toEqual([10]);
  });
});
