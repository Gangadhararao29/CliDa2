import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonService } from '../../services/common.service';
import { LeaseClient } from '../../models/lease-client.model';
import { PendingClient, YearSummary } from '../../models/leaseboard.model';

@Component({
  selector: 'app-leaseboard',
  templateUrl: './leaseboard.component.html',
  styleUrls: ['./leaseboard.component.scss'],
  standalone: false,
})
export class LeaseboardComponent implements OnChanges {
  yearlySummaries: YearSummary[] = [];
  isLoading = true;
  @Input() theme = 'auto';
  @Input() leaseClients: LeaseClient[] | null = null;
  maxYearsToShow = 2;
  yearOffset = 0;
  hasOlderYears = false;
  includeInterest = false;

  constructor(private commonService: CommonService) {}

  get yearsPerPage(): number {
    return this.maxYearsToShow + 1;
  }

  get canShowOlderYears(): boolean {
    return this.hasOlderYears;
  }

  get canShowNewerYears(): boolean {
    return this.yearOffset > 0;
  }

  showOlderYears() {
    if (!this.canShowOlderYears) {
      return;
    }
    this.yearOffset += this.yearsPerPage;
    this.updateDashboardData();
  }

  showNewerYears() {
    if (!this.canShowNewerYears) {
      return;
    }
    this.yearOffset = Math.max(0, this.yearOffset - this.yearsPerPage);
    this.updateDashboardData();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['leaseClients']) {
      this.yearOffset = 0;
      this.updateDashboardData();
    }
  }

  private updateDashboardData() {
    this.isLoading = true;

    const clients = this.leaseClients ?? [];
    if (clients.length === 0) {
      this.yearlySummaries = [];
      this.hasOlderYears = false;
      this.isLoading = false;
      return;
    }

    let currentYear = new Date().getFullYear();
    const cutOffDate = new Date(currentYear, 6, 1);
    if (new Date() < cutOffDate) {
      currentYear--;
    }

    const hasClientWithoutClosedTrans = clients.some(
      (client) => !client.closedTrans || client.closedTrans.length === 0,
    );

    let oldestYearToCompute = currentYear - (this.yearOffset + this.maxYearsToShow);
    if (!hasClientWithoutClosedTrans) {
      const closedYears = clients.flatMap((client) =>
        (client.closedTrans ?? []).map((t) => Number(t.year)),
      );
      const earliestClosedYear = Math.min(...closedYears);
      oldestYearToCompute = Math.min(currentYear, earliestClosedYear);
    }

    const pastYears = [];
    for (let year = currentYear; year >= oldestYearToCompute; year--) {
      pastYears.push(year);
    }

    const summaries = pastYears.map((year) => {
      let pendingClients: PendingClient[] = [];
      return {
        totalAcres: 0,
        totalClients: 0,
        receivedAmount: 0,
        expectedAmount: 0,
        pendingClients,
        year,
      };
    });

    this.leaseClients?.forEach((client) => {
      const sortedClosedTrans = [...(client.closedTrans ?? [])].sort(
        (a, b) => b.year - a.year,
      );
      if (sortedClosedTrans.length > 0) {
        let isIncluded = false;
        const lastAmountPerAcre = sortedClosedTrans[0].amountPerAcre || 30000;

        summaries.forEach((s) => {
          const trans = sortedClosedTrans.find((t) => t.year == s.year);
          if (trans) {
            isIncluded = true;
            s.totalAcres += client.acres || 0;
            s.totalClients += 1;
            s.receivedAmount += trans.principal;
            s.expectedAmount +=
              (trans.acres || client.acres || 0) * trans.amountPerAcre;
          } else if (!isIncluded) {
            s.totalAcres += client.acres || 0;
            s.totalClients += 1;
            s.expectedAmount += (client.acres || 0) * lastAmountPerAcre;
            s.pendingClients.push({
              name: client.name,
              acres: client.acres,
              expectedAmount: (client.acres || 0) * lastAmountPerAcre,
            });
          }
        });
      } else {
        summaries.forEach((year) => {
          year.totalAcres += client.acres || 0;
          year.totalClients += 1;
          year.expectedAmount += (client.acres || 0) * 30000;
          year.pendingClients.push({
            name: client.name,
            acres: client.acres,
            expectedAmount: (client.acres || 0) * 30000,
          });
        });
      }
    });

    const nonEmptySummaries = summaries.filter((s) => s.totalClients > 0);
    if (hasClientWithoutClosedTrans) {
      this.hasOlderYears = true;
    } else {
      this.hasOlderYears =
        this.yearOffset + this.yearsPerPage < nonEmptySummaries.length;
    }

    this.yearlySummaries = nonEmptySummaries.slice(
      this.yearOffset,
      this.yearOffset + this.yearsPerPage,
    );

    this.isLoading = false;
  }

  currencyFormatter(value: number) {
    return this.commonService.formatCurrency(value);
  }

  getPendingAmount(summary: YearSummary): number {
    return Math.max(0, summary.expectedAmount - summary.receivedAmount);
  }

  getProgressRatio(summary: YearSummary): number {
    if (!summary.expectedAmount || summary.expectedAmount <= 0) {
      return 0;
    }
    return Math.min(1, Math.max(0, summary.receivedAmount / summary.expectedAmount));
  }

  getProgressPercent(summary: YearSummary): number {
    return Math.round(this.getProgressRatio(summary) * 100);
  }
}
