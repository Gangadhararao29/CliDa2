import { AccountBackupComponent } from './account-backup.component';

describe('AccountBackupComponent', () => {
  let component: AccountBackupComponent;
  let alertController: jasmine.SpyObj<any>;
  let router: jasmine.SpyObj<any>;
  let firebaseService: jasmine.SpyObj<any>;
  let commonService: jasmine.SpyObj<any>;
  let dataBaseService: jasmine.SpyObj<any>;
  let leaseService: jasmine.SpyObj<any>;

  beforeEach(() => {
    alertController = jasmine.createSpyObj('AlertController', ['create']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    firebaseService = jasmine.createSpyObj('FirebaseService', [
      'loadCloudData',
      'generateBackupResponse',
      'getAutoBackupSettings',
      'saveAutoBackupSettings',
      'initializeAutoBackup',
      'getLastBackupDate',
      'getNextBackupDate',
    ]);
    commonService = jasmine.createSpyObj('CommonService', [
      'presentLoading',
      'dismissLoading',
      'presentToast',
      'setUserPreferences',
      'formatToTitleCase',
    ]);
    commonService.presentLoading.and.resolveTo();
    commonService.dismissLoading.and.resolveTo();
    commonService.formatToTitleCase.and.callFake((v: string) =>
      (v || '').trim(),
    );
    dataBaseService = jasmine.createSpyObj('DataBaseService', [
      'saveBulkClients',
    ]);
    dataBaseService.saveBulkClients.and.resolveTo();
    leaseService = jasmine.createSpyObj('LeaseService', ['restoreFromCloud']);
    leaseService.restoreFromCloud.and.resolveTo();

    component = new AccountBackupComponent(
      alertController,
      router,
      firebaseService,
      commonService,
      dataBaseService,
      leaseService,
    );
  });

  describe('importHandler hard restore safety', () => {
    it('replaces both collections when both cloud docs exist', async () => {
      await component.importHandler(
        {
          clients: [{ name: 'Alice', data: [] }],
          leases: [{ id: 1 }],
          hasClientsDoc: true,
          hasLeasesDoc: true,
        },
        true,
      );

      expect(dataBaseService.saveBulkClients).toHaveBeenCalledWith(
        [{ name: 'Alice', data: [] }],
        true,
      );
      expect(leaseService.restoreFromCloud).toHaveBeenCalledWith(
        [{ id: 1 }],
        true,
      );
    });

    it('replaces only clients when leases doc is missing', async () => {
      await component.importHandler(
        {
          clients: [{ name: 'Alice', data: [] }],
          leases: [],
          hasClientsDoc: true,
          hasLeasesDoc: false,
        },
        true,
      );

      expect(dataBaseService.saveBulkClients).toHaveBeenCalledWith(
        [{ name: 'Alice', data: [] }],
        true,
      );
      expect(leaseService.restoreFromCloud).not.toHaveBeenCalled();
    });

    it('replaces only leases when clients doc is missing', async () => {
      await component.importHandler(
        {
          clients: [],
          leases: [{ id: 1 }],
          hasClientsDoc: false,
          hasLeasesDoc: true,
        },
        true,
      );

      expect(dataBaseService.saveBulkClients).not.toHaveBeenCalled();
      expect(leaseService.restoreFromCloud).toHaveBeenCalledWith(
        [{ id: 1 }],
        true,
      );
    });

    it('skips both collections when both cloud docs are missing', async () => {
      await component.importHandler(
        {
          clients: [],
          leases: [],
          hasClientsDoc: false,
          hasLeasesDoc: false,
        },
        true,
      );

      expect(dataBaseService.saveBulkClients).not.toHaveBeenCalled();
      expect(leaseService.restoreFromCloud).not.toHaveBeenCalled();
    });

    it('restores explicitly empty arrays when cloud docs exist', async () => {
      await component.importHandler(
        {
          clients: [],
          leases: [],
          hasClientsDoc: true,
          hasLeasesDoc: true,
        },
        true,
      );

      expect(dataBaseService.saveBulkClients).toHaveBeenCalledWith([], true);
      expect(leaseService.restoreFromCloud).toHaveBeenCalledWith([], true);
    });
  });

  describe('normalizeExcelDate', () => {
    it('preserves January 1 local Date without shifting to previous year', () => {
      expect(component.normalizeExcelDate(new Date(2024, 0, 1, 0, 0, 0))).toBe(
        '2024-01-01',
      );
    });

    it('rounds times slightly before midnight across year boundaries', () => {
      expect(
        component.normalizeExcelDate(new Date(2023, 11, 31, 23, 59, 50)),
      ).toBe('2024-01-01');
    });

    it('converts Excel serial dates without timezone drift', () => {
      expect(component.normalizeExcelDate(45292)).toBe('2024-01-01');
    });
  });

  describe('parseExcelRows', () => {
    it('validates rows and preserves startDate, closedOn, and text characters', () => {
      const { clientsData, invalidRows } = component.parseExcelRows([
        {
          name: '+Alice',
          principal: 10000,
          interest: 1.5,
          startDate: new Date(2024, 0, 1, 0, 0, 0),
          closedOn: new Date(2024, 11, 31, 23, 59, 45),
          comments: '- Note with = sign',
        },
        {
          name: '',
          principal: 5000,
          interest: 1.5,
          startDate: '2024-01-01',
        },
        {
          name: 'Bob',
          principal: -100,
          interest: 1.5,
          startDate: '2024-01-01',
        },
        {
          name: 'Carol',
          principal: 1000,
          interest: 1.5,
          startDate: '2024-05-01',
          closedOn: '2024-04-01',
        },
      ]);

      expect(clientsData.length).toBe(1);
      expect(clientsData[0].name).toBe('+Alice');
      expect(clientsData[0].data[0].startDate).toBe('2024-01-01');
      expect(clientsData[0].data[0].closedOn).toBe('2025-01-01');
      expect(clientsData[0].data[0].comments).toBe('- Note with = sign');
      expect(invalidRows.length).toBe(3);
    });
  });
});
