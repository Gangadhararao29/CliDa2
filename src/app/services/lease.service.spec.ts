import { TestBed } from '@angular/core/testing';
import { LeaseService } from './lease.service';

describe('LeaseService', () => {
  let service: LeaseService;
  let collection: jasmine.SpyObj<any>;
  let document: jasmine.SpyObj<any>;
  let database: jasmine.SpyObj<any>;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LeaseService);

    document = jasmine.createSpyObj('LeaseDocument', ['get', 'update', 'delete']);
    collection = jasmine.createSpyObj('LeaseCollection', ['doc', 'add', 'get']);
    collection.doc.and.returnValue(document);
    database = jasmine.createSpyObj('LocalBase', ['collection', 'delete']);
    database.config = { debug: false };
    database.collection.and.returnValue(collection);
    (service as any).db = database;
  });

  describe('saveLeaseClients', () => {
    it('updates a lease record when its ID already exists', async () => {
      const client = { id: 12, name: 'North Farm' };
      document.get.and.resolveTo({ ...client });
      document.update.and.resolveTo();

      await service.saveLeaseClients(client);

      expect(database.collection).toHaveBeenCalledWith('leaseClients');
      expect(collection.doc).toHaveBeenCalledWith({ id: 12 });
      expect(document.update).toHaveBeenCalledWith(
        jasmine.objectContaining({
          ...client,
          lastModifiedOn: jasmine.any(Number),
        }),
      );
      expect(collection.add).not.toHaveBeenCalled();
    });

    it('adds a lease record when its ID does not exist', async () => {
      const client = { id: 13, name: 'South Farm' };
      document.get.and.resolveTo(null);
      collection.add.and.resolveTo('new-key');

      await service.saveLeaseClients(client);

      expect(collection.add).toHaveBeenCalledWith(
        jasmine.objectContaining({
          ...client,
          lastModifiedOn: jasmine.any(Number),
        }),
      );
      expect(document.update).not.toHaveBeenCalled();
    });

    it('preserves existing lastModifiedOn when preserveTimestamp is true', async () => {
      const originalTs = 1700000000000;
      const client = { id: 14, name: 'East Farm', lastModifiedOn: originalTs };
      document.get.and.resolveTo({ ...client });
      document.update.and.resolveTo();

      await service.saveLeaseClients(client, { preserveTimestamp: true });

      expect(document.update).toHaveBeenCalledWith(
        jasmine.objectContaining({
          id: 14,
          name: 'East Farm',
          lastModifiedOn: originalTs,
        }),
      );
    });
  });

  describe('getCurrentLeaseYear', () => {
    it('returns the previous year on June 30', () => {
      expect(service.getCurrentLeaseYear(new Date(2025, 5, 30))).toBe(2024);
    });

    it('rolls over to the current year on July 1', () => {
      expect(service.getCurrentLeaseYear(new Date(2025, 6, 1))).toBe(2025);
    });
  });

  describe('cleanLeaseClients', () => {
    it('preserves modification timestamps while sorting closedTrans', async () => {
      const originalTs = 1700000000000;
      const lease = {
        id: 21,
        name: 'West Farm',
        lastModifiedOn: originalTs,
        closedTrans: [{ year: 2022 }, { year: 2024 }],
      };
      spyOn(service, 'getLeaseClients').and.resolveTo([lease]);
      document.get.and.resolveTo({ ...lease });
      document.update.and.resolveTo();

      await service.cleanLeaseClients();

      expect(document.update).toHaveBeenCalledWith(
        jasmine.objectContaining({
          id: 21,
          lastPaidYear: 2024,
          lastModifiedOn: originalTs,
        }),
      );
    });
  });

  describe('restoreFromCloud', () => {
    it('preserves cloud timestamps during soft restore', async () => {
      const cloudTs = 1710000000000;
      const cloudLease = { id: 31, name: 'Cloud Farm', lastModifiedOn: cloudTs };
      document.get.and.resolveTo(null);
      collection.add.and.resolveTo('key');

      await service.restoreFromCloud([cloudLease], false);

      expect(collection.add).toHaveBeenCalledWith(
        jasmine.objectContaining({
          id: 31,
          name: 'Cloud Farm',
          lastModifiedOn: cloudTs,
        }),
      );
    });
  });

  describe('upLoadToCloud', () => {
    it('returns lease clients in the cloud backup payload', async () => {
      const clients = [{ id: 12, name: 'North Farm' }];
      spyOn(service, 'getLeaseClients').and.resolveTo(clients);

      await expectAsync(service.upLoadToCloud()).toBeResolvedTo({
        name: 'LEASE_CLIENTS',
        data: clients,
      });
    });

    it('returns no payload when there are no lease clients', async () => {
      spyOn(service, 'getLeaseClients').and.resolveTo([]);

      await expectAsync(service.upLoadToCloud()).toBeResolvedTo(undefined);
    });
  });
});
