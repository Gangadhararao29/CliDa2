import { TestBed } from '@angular/core/testing';

import { CommonService } from './common.service';

describe('CommonService', () => {
  let service: CommonService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CommonService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('formatToTitleCase', () => {
    it('trims whitespace and normalizes each name part', () => {
      expect(service.formatToTitleCase('  aLICE mCDONALD  ')).toBe(
        'Alice Mcdonald',
      );
    });
  });

  describe('formatCurrency', () => {
    it('formats values using Indian digit grouping and two decimal places', () => {
      expect(service.formatCurrency(1234567.256)).toBe('₹ 12,34,567.26');
    });

    it('returns an empty string for missing or non-numeric values', () => {
      expect(service.formatCurrency(null)).toBe('');
      expect(service.formatCurrency(undefined)).toBe('');
      expect(service.formatCurrency(Number.NaN)).toBe('');
      expect(service.formatCurrency('not a number' as any)).toBe('');
    });

    it('keeps the legacy currency formatter aligned with the canonical method', () => {
      expect(service.currencyFormatter(1250)).toBe(service.formatCurrency(1250));
    });
  });

  describe('replaceUndefinedWithNull', () => {
    it('replaces top-level undefined values without changing other values', () => {
      const value = {
        missing: undefined,
        present: 0,
        nested: { missing: undefined },
      };

      const result = service.replaceUndefinedWithNull(value);

      expect(result).toBe(value);
      expect(result).toEqual({
        missing: null,
        present: 0,
        nested: { missing: undefined },
      });
    });
  });

  describe('loading concurrency', () => {
    it('keeps the loading overlay visible until all overlapping calls dismiss', async () => {
      const fakeLoading = jasmine.createSpyObj('HTMLIonLoadingElement', [
        'present',
        'dismiss',
      ]);
      fakeLoading.present.and.resolveTo();
      fakeLoading.dismiss.and.resolveTo(true);

      const loadingController = (service as any).loadingController;
      spyOn(loadingController, 'create').and.resolveTo(fakeLoading);

      await service.presentLoading('First');
      await service.presentLoading('Second');

      expect(loadingController.create).toHaveBeenCalledTimes(1);
      expect(fakeLoading.message).toBe('Second');

      await service.dismissLoading();
      expect(fakeLoading.dismiss).not.toHaveBeenCalled();

      await service.dismissLoading();
      expect(fakeLoading.dismiss).toHaveBeenCalledTimes(1);
    });
  });
});
