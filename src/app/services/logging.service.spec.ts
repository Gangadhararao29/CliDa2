import { TestBed } from '@angular/core/testing';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';
import { LoggingService } from './logging.service';

describe('LoggingService', () => {
  let service: LoggingService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LoggingService);
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('records a new client operation and marks stored data as modified', () => {
    const newClient = {
      name: 'Ada Lovelace',
      data: [{ principal: 2500, interest: 1.5 }],
    };

    service.addOperationLog('new', null, newClient);

    expect(LocalStorageUtils.getItem(localStorConsts.logs)).toEqual([
      {
        operation: 'new',
        modifiedOn: service.today,
        data: { name: 'Ada Lovelace', principal: 2500, interest: 1.5 },
      },
    ]);
    expect(LocalStorageUtils.getStringItem(localStorConsts.lastDataModified)).toEqual(
      jasmine.any(String),
    );
  });

  it('formats bulk operation logs with summed principal and the client name', () => {
    LocalStorageUtils.setItem(localStorConsts.logs, [
      {
        operation: 'bulk new',
        modifiedOn: service.today,
        bulkData: {
          name: 'Ada Lovelace',
          data: [
            { principal: 2500, interest: 1.5, startDate: '2024-01-01' },
            { principal: 7500, interest: 1.75, startDate: '2024-02-01' },
          ],
        },
      },
    ]);

    expect(service.formatLogDataForUI()).toEqual([
      {
        operation: 'bulk new',
        name: 'Ada Lovelace',
        interest: 1.5,
        startDate: '2024-01-01',
        principal: 10000,
      },
    ]);
  });

  it('logs the record at the specified index for delete operations', () => {
    const client = {
      name: 'Ada Lovelace',
      data: [
        { principal: 1000, interest: 1.2 },
        { principal: 5000, interest: 1.8 },
      ],
    };

    service.addOperationLog('delete', client, [], 1);

    expect(LocalStorageUtils.getItem(localStorConsts.logs)).toEqual([
      {
        operation: 'delete',
        modifiedOn: service.today,
        data: { name: 'Ada Lovelace', principal: 5000, interest: 1.8 },
      },
    ]);
  });
});