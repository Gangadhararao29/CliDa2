import { computed } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';
import { ConsoleLogService } from './console-log.service';

describe('ConsoleLogService', () => {
  let originalError: typeof console.error;
  let originalWarn: typeof console.warn;

  beforeEach(() => {
    originalError = console.error;
    originalWarn = console.warn;
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    console.error = originalError;
    console.warn = originalWarn;
    localStorage.clear();
  });

  it('persists added entries immediately and defers signal updates outside reactive reads', fakeAsync(() => {
    const service = TestBed.inject(ConsoleLogService);

    const readInReactiveContext = computed(() => {
      service.add({
        timestamp: new Date('2026-12-07T14:00:00.000Z'),
        level: 'error',
        message: 'Sample error during render',
      });
      return service.logs();
    });

    expect(() => readInReactiveContext()).not.toThrow();
    expect(readInReactiveContext().length).toBe(0);

    const stored = LocalStorageUtils.getItem<any[]>(localStorConsts.consoleLogs);
    expect(stored?.length).toBe(1);
    expect(stored?.[0].message).toBe('Sample error during render');

    tick(0);

    expect(service.logs().length).toBe(1);
    expect(service.logs()[0].message).toBe('Sample error during render');
  }));

  it('cancels pending signal updates when cleared', fakeAsync(() => {
    const service = TestBed.inject(ConsoleLogService);

    service.add({
      timestamp: new Date('2026-12-07T14:00:00.000Z'),
      level: 'warn',
      message: 'Pending warning',
    });

    service.clear();
    tick(0);

    expect(service.logs()).toEqual([]);
    expect(LocalStorageUtils.getItem(localStorConsts.consoleLogs)).toEqual([]);
  }));
});
