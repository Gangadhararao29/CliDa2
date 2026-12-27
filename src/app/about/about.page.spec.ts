import { AboutPage } from './about.page';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';

describe('AboutPage', () => {
  let component: AboutPage;
  let alertController: jasmine.SpyObj<any>;
  let httpClient: jasmine.SpyObj<any>;
  let commonService: jasmine.SpyObj<any>;
  let dataBaseService: jasmine.SpyObj<any>;
  let leaseService: jasmine.SpyObj<any>;

  beforeEach(() => {
    localStorage.clear();
    alertController = jasmine.createSpyObj('AlertController', ['create']);
    httpClient = jasmine.createSpyObj('HttpClient', ['get']);
    commonService = jasmine.createSpyObj('CommonService', [
      'presentToast',
      'presentLoading',
      'dismissLoading',
      'getTheme',
      'applyTheme',
    ]);
    commonService.presentLoading.and.resolveTo();
    commonService.dismissLoading.and.resolveTo();
    dataBaseService = jasmine.createSpyObj('DataBaseService', [
      'deleteDataBase',
      'cleanClientsData',
      'cleanApprovedData',
    ]);
    leaseService = jasmine.createSpyObj('LeaseService', [
      'deleteDataBase',
      'cleanLeaseClients',
    ]);

    LocalStorageUtils.setStringItem(localStorConsts.theme, 'dark');

    component = new AboutPage(
      alertController,
      httpClient,
      commonService,
      dataBaseService,
      leaseService,
    );
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('reads raw string theme preference correctly', () => {
    expect(component.themeName).toBe('dark');
  });

  it('reports partial failure during resetData without clearing localStorage', async () => {
    dataBaseService.deleteDataBase.and.resolveTo();
    leaseService.deleteDataBase.and.rejectWith(new Error('lease delete failed'));

    await component.resetData();

    expect(LocalStorageUtils.getStringItem(localStorConsts.theme)).toBe('dark');
    expect(commonService.presentToast).toHaveBeenCalledWith(
      jasmine.stringMatching(/Partial reset failure.*leases/i),
      'failedToastClass',
      'alert-outline',
    );
  });

  it('handles errors in cleanData gracefully', async () => {
    leaseService.cleanLeaseClients.and.rejectWith(new Error('clean failed'));
    dataBaseService.cleanClientsData.and.resolveTo();

    await component.cleanData();

    expect(commonService.presentToast).toHaveBeenCalledWith(
      'Failed to clean data.',
      'failedToastClass',
      'alert-outline',
    );
    expect(commonService.dismissLoading).toHaveBeenCalled();
  });
});
