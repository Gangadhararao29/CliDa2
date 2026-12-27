import { TestBed } from '@angular/core/testing';
import { DataBaseService } from './data-base.service';
import { CommonService } from './common.service';
import { LoggingService } from './logging.service';

describe('DataBaseService', () => {
  let service: DataBaseService;
  let commonService: jasmine.SpyObj<CommonService>;
  let loggingService: jasmine.SpyObj<LoggingService>;

  beforeEach(() => {
    commonService = jasmine.createSpyObj<CommonService>(
      'CommonService',
      ['formatToTitleCase'],
    );
    loggingService = jasmine.createSpyObj<LoggingService>(
      'LoggingService',
      ['addOperationLog'],
    );
    commonService.formatToTitleCase.and.returnValue('Ada Lovelace');

    TestBed.configureTestingModule({
      providers: [
        DataBaseService,
        { provide: CommonService, useValue: commonService },
        { provide: LoggingService, useValue: loggingService },
      ],
    });
    service = TestBed.inject(DataBaseService);
  });

  describe('createDataRecords', () => {
    it('merges new records into an existing client and logs a single addition', async () => {
      const existingClient: {
        name: string;
        data: Array<{ principal: number }>;
        lastModifiedOn?: number;
      } = {
        name: 'Ada Lovelace',
        data: [{ principal: 100 }],
      };
      const newRecord = { principal: 200 };
      const payload: {
        name: string;
        data: Array<{ principal: number }>;
        lastModifiedOn?: number;
      } = { name: ' ada lovelace ', data: [newRecord] };
      spyOn(service, 'getClientByName').and.resolveTo(existingClient);
      const updateSpy = spyOn(service, 'updateClientRecordByName').and.resolveTo();

      await service.createDataRecords(payload);

      expect(commonService.formatToTitleCase).toHaveBeenCalledWith(' ada lovelace ');
      expect(loggingService.addOperationLog).toHaveBeenCalledWith(
        'new',
        null,
        payload,
      );
      expect(existingClient.data).toEqual([
        { principal: 100 },
        newRecord,
      ]);
      expect(updateSpy).toHaveBeenCalledWith(existingClient);
      expect(existingClient.lastModifiedOn).toEqual(jasmine.any(Number));
    });

    it('saves a new client and logs a bulk addition when multiple records are supplied', async () => {
      const payload: {
        name: string;
        data: Array<{ principal: number }>;
        lastModifiedOn?: number;
      } = {
        name: 'ada lovelace',
        data: [{ principal: 100 }, { principal: 200 }],
      };
      spyOn(service, 'getClientByName').and.resolveTo(null);
      const saveSpy = spyOn(service, 'saveNewClient').and.resolveTo('new-key');

      await service.createDataRecords(payload);

      expect(loggingService.addOperationLog).toHaveBeenCalledWith(
        'bulk new',
        null,
        payload,
      );
      expect(saveSpy).toHaveBeenCalledWith(payload);
      expect(payload.name).toBe('Ada Lovelace');
      expect(payload.lastModifiedOn).toEqual(jasmine.any(Number));
    });
  });

  describe('deleteClientData', () => {
    it('removes one record and updates the client when records remain', async () => {
      const clientData = {
        name: 'Ada Lovelace',
        data: [{ principal: 100 }, { principal: 200 }],
      };
      const updateSpy = spyOn(service, 'updateClientByKey').and.resolveTo();

      await service.deleteClientData(clientData, 0, 'client-key');

      expect(loggingService.addOperationLog).toHaveBeenCalledWith(
        'delete',
        clientData,
        [],
        0,
      );
      expect(clientData.data).toEqual([{ principal: 200 }]);
      expect(updateSpy).toHaveBeenCalledWith('client-key', clientData);
    });

    it('deletes the client when its final record is removed', async () => {
      const clientData = { name: 'Ada Lovelace', data: [{ principal: 100 }] };
      const deleteSpy = spyOn(service, 'deleteClientByKey').and.resolveTo();
      const updateSpy = spyOn(service, 'updateClientRecordByName').and.resolveTo();

      await service.deleteClientData(clientData, 0, 'client-key');

      expect(clientData.data).toEqual([]);
      expect(deleteSpy).toHaveBeenCalledWith('client-key');
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });
});
