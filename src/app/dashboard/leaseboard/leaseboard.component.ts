import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonService } from '../../services/common.service';
import { LeaseClient } from '../../calculator2/models/leaseClient.model'; // Adjust path if needed

export interface PendingClient {
  name: string;
  acres: number;
  expectedAmount: number;
}

export interface YearSummary {
  year: number;
  totalAcres: number;
  receivedAmount: number;
  expectedAmount: number;
  // pendingAmount: number;
  pendingClients: PendingClient[];
  totalClients: number;
}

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
  includeInterest = false;

  constructor(private commonService: CommonService) {}

  ngOnChanges(changes: SimpleChanges) {
    if (changes['leaseClients']) {
      this.updateDashboardData();
    }
  }

  private updateDashboardData() {
    this.isLoading = true;

    let currentYear = new Date().getFullYear();
    const cutOffDate = new Date(currentYear, 6, 1);
    if (new Date() < cutOffDate) {
      currentYear--;
    }

    const pastYears = [];
    for (let i = this.maxYearsToShow; i >= 0; i--) {
      pastYears.unshift(currentYear - i);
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
      client.closedTrans.sort((a, b) => b.year - a.year);
      if (client.closedTrans.length > 0) {
        let isIncluded = false;
        let lastAmountPerAcre = client.closedTrans[0].amountPerAcre || 30000;

        summaries.forEach((s) => {
          const trans = client.closedTrans.find((t) => t.year == s.year);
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

    this.yearlySummaries = summaries;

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
