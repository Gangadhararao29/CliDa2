import { LeasesComponent } from './leases.component';
import { CalculationService } from '../../services/calculation.service';

describe('LeasesComponent', () => {
  let component: LeasesComponent;
  let commonService: jasmine.SpyObj<any>;
  let leaseService: jasmine.SpyObj<any>;
  let calculationService: CalculationService;
  let alertController: jasmine.SpyObj<any>;
  let shareContentService: jasmine.SpyObj<any>;

  beforeEach(() => {
    commonService = jasmine.createSpyObj('CommonService', [
      'presentToast',
      'formatCurrency',
    ]);
    Object.defineProperty(commonService, 'today', { value: '2025-07-01' });
    leaseService = jasmine.createSpyObj('LeaseService', [
      'getLeaseClients',
      'saveLeaseClients',
      'deleteLeaseClient',
      'getCurrentLeaseYear',
    ]);
    leaseService.getLeaseClients.and.resolveTo([]);
    leaseService.saveLeaseClients.and.resolveTo();
    leaseService.deleteLeaseClient.and.resolveTo();
    leaseService.getCurrentLeaseYear.and.returnValue(2025);
    calculationService = new CalculationService();
    alertController = jasmine.createSpyObj('AlertController', ['create']);
    shareContentService = jasmine.createSpyObj('ShareContentService', [
      'shareText',
    ]);

    component = new LeasesComponent(
      commonService,
      leaseService,
      calculationService,
      alertController,
      shareContentService,
    );
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('finalizePayment', () => {
    it('invalidates calculation results when any calculation-dependent input changes', () => {
      component.showLeaseCalculatedData = true;
      component.finalAmount = 23600;
      component.calculationResults = [
        {
          year: 2024,
          principal: 20000,
          amountPerAcre: 10000,
          interestRate: 1.5,
          startDate: '2024-07-01',
          endDate: '2025-07-01',
          timePeriod: { y: 1, m: 0, d: 0, tm: 12 },
          interest: 3600,
          totalAmount: 23600,
        },
      ];

      component.onCalculationInputChange();

      expect(component.showLeaseCalculatedData).toBeFalse();
      expect(component.calculationResults).toEqual([]);
      expect(component.finalAmount).toBe(0);
    });

    it('blocks saving when calculation was invalidated or form is dirty', async () => {
      component.activeLease = {
        id: 1,
        name: 'Farm A',
        acres: 2,
        lastPaidYear: 2024,
        endDate: '2025-07-01',
        transactions: [
          {
            amountPerAcre: 10000,
            interest: 1.5,
            startDate: '2024-07-01',
          },
        ],
        closedTrans: [],
        notes: '',
      };

      component.showLeaseCalculatedData = false;
      await component.finalizePayment();
      expect(leaseService.saveLeaseClients).not.toHaveBeenCalled();

      component.showLeaseCalculatedData = true;
      component.formRef = { dirty: true, value: {} } as any;
      await component.finalizePayment();
      expect(leaseService.saveLeaseClients).not.toHaveBeenCalled();
      expect(component.showLeaseCalculatedData).toBeFalse();
      expect(commonService.presentToast).toHaveBeenCalledWith(
        jasmine.stringMatching(/calculate again/i),
        'failedToastClass',
        'alert-circle',
      );
    });

    it('uses the latest form values and recalculates when saving', async () => {
      component.activeLease = {
        id: 1,
        name: 'Farm A',
        acres: 1,
        lastPaidYear: 2024,
        endDate: '2025-01-01',
        transactions: [
          {
            amountPerAcre: 10000,
            interest: 1.5,
            startDate: '2024-07-01',
          },
        ],
        closedTrans: [],
        notes: '',
      };
      component.showLeaseCalculatedData = true;
      component.formRef = {
        dirty: false,
        value: {
          name: 'Farm A Updated',
          acres: 2,
          endDate: '2025-07-01',
          notes: 'Updated notes',
          lastPaidYear: 2024,
        },
      } as any;

      await component.finalizePayment();

      expect(leaseService.saveLeaseClients).toHaveBeenCalledTimes(1);
      const saved = leaseService.saveLeaseClients.calls.mostRecent().args[0];
      expect(saved.name).toBe('Farm A Updated');
      expect(saved.acres).toBe(2);
      expect(saved.endDate).toBe('2025-07-01');
      expect(saved.closedTrans[0].principal).toBe(20000);
      expect(saved.closedTrans[0].interest).toBe(3600);
      expect(saved.closedTrans[0].totalAmount).toBe(23600);
    });

    it('rejects finalization when dates are reversed', async () => {
      component.activeLease = {
        id: 2,
        name: 'Farm B',
        acres: 1,
        lastPaidYear: 2024,
        endDate: '2024-01-01',
        transactions: [
          {
            amountPerAcre: 10000,
            interest: 1.5,
            startDate: '2024-07-01',
          },
        ],
        closedTrans: [],
        notes: '',
      };
      component.showLeaseCalculatedData = true;

      await component.finalizePayment();

      expect(leaseService.saveLeaseClients).not.toHaveBeenCalled();
      expect(commonService.presentToast).toHaveBeenCalledWith(
        jasmine.stringMatching(/Invalid lease inputs/i),
        'failedToastClass',
        'alert-circle',
      );
    });

    it('recalculates multiple lease transactions accurately', async () => {
      component.activeLease = {
        id: 3,
        name: 'Farm C',
        acres: 1,
        lastPaidYear: 2023,
        endDate: '2025-07-01',
        transactions: [
          {
            amountPerAcre: 10000,
            interest: 1,
            startDate: '2023-07-01',
          },
          {
            amountPerAcre: 10000,
            interest: 1,
            startDate: '2024-07-01',
          },
        ],
        closedTrans: [],
        notes: '',
      };
      component.showLeaseCalculatedData = true;

      await component.finalizePayment();

      const saved = leaseService.saveLeaseClients.calls.mostRecent().args[0];
      expect(saved.closedTrans.length).toBe(2);
      expect(saved.closedTrans[0].year).toBe(2024);
      expect(saved.closedTrans[0].interest).toBe(1200);
      expect(saved.closedTrans[1].year).toBe(2023);
      expect(saved.closedTrans[1].interest).toBe(2400);
    });
  });

  describe('deleteActiveLeaseHandler', () => {
    it('shows error toast and preserves lease when deletion fails', async () => {
      const lease: any = { id: 99, name: 'Keep Me', closedTrans: [] };
      component.leaseClients = [lease];
      component.activeLease = lease;
      leaseService.deleteLeaseClient.and.rejectWith(new Error('DB error'));

      await component.deleteActiveLeaseHandler(0);

      expect(component.leaseClients.length).toBe(1);
      expect(component.activeLease).toBe(lease);
      expect(commonService.presentToast).toHaveBeenCalledWith(
        'Failed to delete lease.',
        'failedToastClass',
        'alert-outline',
      );
    });

    it('removes lease and shows success toast after deletion succeeds', async () => {
      const lease: any = { id: 100, name: 'Delete Me', closedTrans: [] };
      component.leaseClients = [lease];
      component.activeLease = lease;
      leaseService.deleteLeaseClient.and.resolveTo();

      await component.deleteActiveLeaseHandler(0);

      expect(component.leaseClients.length).toBe(0);
      expect(component.activeLease).toBeNull();
      expect(commonService.presentToast).toHaveBeenCalledWith(
        'Lease deleted successfully',
        'successToastClass',
        'trash-outline',
      );
    });
  });
});
