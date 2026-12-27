import { TestBed } from '@angular/core/testing';

import { CalculationService } from './calculation.service';

describe('CalculationService', () => {
  let service: CalculationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CalculationService);
  });

  describe('calculateTimePeriod', () => {
    it('returns days, months, years, and total months for an elapsed period', () => {
      const startDate = '2024-01-15T12:00:00';
      const endDate = '2025-04-20T12:00:00';

      expect(service.calculateTimePeriod(startDate, endDate)).toEqual({
        d: 5,
        m: 3,
        y: 1,
        tm: 12 + 3 + 5 / 30,
      });
    });

    it('returns NaN values when the end date is before the start date', () => {
      const result = service.calculateTimePeriod(
        '2025-01-01T12:00:00',
        '2024-12-31T12:00:00',
      );

      expect(Number.isNaN(result.d)).toBe(true);
      expect(Number.isNaN(result.m)).toBe(true);
      expect(Number.isNaN(result.y)).toBe(true);
      expect(Number.isNaN(result.tm)).toBe(true);
    });
  });

  describe('calculateTotalInterest', () => {
    it('calculates simple interest for a period shorter than one compounding interval', () => {
      const data = {
        startDate: '2024-01-01T12:00:00',
        principal: 1000,
        rate: 1.5,
      };

      expect(service.calculateTotalInterest(data, '2025-07-01T12:00:00')).toEqual([
        {
          start: 0,
          end: 1.5,
          principal: 1000,
          intAmt: 270,
        },
      ]);
    });

    it('compounds completed intervals and calculates interest for the remaining period', () => {
      const data = {
        startDate: '2020-01-01T12:00:00',
        principal: 1000,
        rate: 1.5,
      };

      const result = service.calculateTotalInterest(data, '2026-07-01T12:00:00');

      expect(result.length).toBe(3);
      expect(result[0]).toEqual({
        start: 0,
        end: 3,
        principal: 1000,
        intAmt: 540,
      });
      expect(result[1].start).toBe(3);
      expect(result[1].end).toBe(6);
      expect(result[1].principal).toBe(1540);
      expect(result[1].intAmt).toBeCloseTo(831.6, 10);
      expect(result[2].start).toBe(6);
      expect(result[2].end).toBe(6.5);
      expect(result[2].principal).toBeCloseTo(2371.6, 10);
      expect(result[2].intAmt).toBeCloseTo(213.444, 10);
    });

    it('guards against non-positive compounding intervals', () => {
      const data = {
        startDate: '2020-01-01T12:00:00',
        principal: 1000,
        rate: 1.5,
      };
      const result = service.calculateTotalInterest(data, '2026-07-01T12:00:00', 0);
      expect(result).toEqual([
        {
          start: 0,
          end: 0,
          principal: 1000,
          intAmt: 0,
        },
      ]);
    });

    it('coerces string principals to numbers before compounding', () => {
      const data = {
        startDate: '2020-01-01T12:00:00',
        principal: '1000',
        rate: '1.5',
      };
      const result = service.calculateTotalInterest(data, '2026-07-01T12:00:00');
      expect(result[1].principal).toBe(1540);
    });
  });
});
