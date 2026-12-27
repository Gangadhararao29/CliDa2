import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class CalculationService {
  get today(): string {
    return new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  }

  constructor() {}

  private parseLocalDate(value: string | Date): Date {
    if (value instanceof Date) {
      return value;
    }
    if (typeof value === 'string') {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
      if (match) {
        return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
      }
    }
    return new Date(value);
  }

  calculateTimePeriod(startDate, endDate = this.today) {
    const sd = this.parseLocalDate(startDate);
    const ed = this.parseLocalDate(endDate);
    if (Number.isNaN(sd.getTime()) || Number.isNaN(ed.getTime())) {
      return { d: NaN, m: NaN, y: NaN, tm: NaN };
    }
    const d1 = sd.getDate();
    const m1 = sd.getMonth() + 1;
    const y1 = sd.getFullYear();
    const d2 = ed.getDate();
    const m2 = ed.getMonth() + 1;
    const y2 = ed.getFullYear();

    let d = d2 - d1;
    let m = m2 - m1;
    let y = y2 - y1;

    if (d < 0) {
      d += 30;
      m -= 1;
    }
    if (m < 0) {
      m += 12;
      y -= 1;
    }
    if (y < 0) {
      return { d: NaN, m: NaN, y: NaN, tm: NaN };
    } else {
      return { d, m, y, tm: 12 * y + m + d / 30 };
    }
  }

  calculateTotalInterest(data, endDate = this.today, ci = 3) {
    const principal = Number(data?.principal);
    const rate = Number(data?.rate);
    const compoundingInterval = Number(ci);

    if (
      !Number.isFinite(principal) ||
      !Number.isFinite(rate) ||
      !Number.isFinite(compoundingInterval) ||
      compoundingInterval <= 0
    ) {
      return [
        {
          start: 0,
          end: 0,
          principal: Number.isFinite(principal) ? principal : 0,
          intAmt: 0,
        },
      ];
    }

    let { tm } = this.calculateTimePeriod(data.startDate, endDate);
    if (Number.isNaN(tm)) {
      return [
        {
          start: 0,
          end: 0,
          principal,
          intAmt: 0,
        },
      ];
    }

    let runningPrincipal = principal;
    let start = 0;
    const resultArray = [];
    while (tm > compoundingInterval * 12) {
      tm -= compoundingInterval * 12;
      const intAmt = runningPrincipal * rate * 0.12 * compoundingInterval;
      resultArray.push({
        start,
        end: start + compoundingInterval,
        principal: runningPrincipal,
        intAmt,
      });
      runningPrincipal += intAmt;
      start += compoundingInterval;
    }
    const remInt = (runningPrincipal * rate * tm) / 100.0;
    resultArray.push({
      start,
      end: Number((start + tm / 12.0).toFixed(2)),
      principal: runningPrincipal,
      intAmt: remInt,
    });
    return resultArray;
  }

  getTotalInterestAmount(data, endDate = this.today, ci = 3): number {
    const intArr = this.calculateTotalInterest(data, endDate, ci);
    const total = intArr.reduce((sum, slice) => sum + (slice.intAmt || 0), 0);
    return Math.round(total * 100) / 100;
  }
}
