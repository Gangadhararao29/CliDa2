import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { ChartConfiguration, ChartData, ChartType } from 'chart.js';

@Component({
  selector: 'app-bar-chart-interest-distribution',
  templateUrl: './bar-chart-interest-distribution.component.html',
  styleUrls: ['./bar-chart-interest-distribution.component.scss'],
  standalone: false,
})
export class BarChartInterestDistributionComponent implements OnChanges {
  @Input() rawData: any[]; // Expecting 'totalClients'

  public barChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    locale: 'en-IN',
    scales: {
      x: {
        stacked: true,
        title: {
          display: true,
          text: 'Interest Rate %',
          color: '#909090',
        },
        ticks: { color: '#909090' },
        grid: { color: '#50505050' },
      },
      y: {
        stacked: true,
        min: 0,
        ticks: {
          color: '#909090',
          callback: (label: number) => Math.round(label / 100000) + 'L',
        },
        grid: { color: '#50505050' },
      },
    },
    plugins: {
      legend: {
        display: true,
        labels: { color: '#909090' },
      },
      title: {
        display: true,
        text: 'Interest Rate Distribution',
        color: '#909090',
        font: { size: 16 },
      },
    },
    maintainAspectRatio: false,
  };
  public barChartType: ChartType = 'bar';
  public barChartData: ChartData<'bar'>;

  constructor() {}

  ngOnChanges(changes: SimpleChanges) {
    if (changes.rawData && changes.rawData.currentValue) {
      this.processData(changes.rawData.currentValue);
    }
  }

  processData(clients: any[]) {
    const step = 0.25;

    const creditsByBucket: Record<number, number> = {};
    const debitsByBucket: Record<number, number> = {};

    const dataObject = (Array.isArray(clients) ? clients : [])
      .flatMap((c) => (Array.isArray(c?.data?.data) ? c.data.data : []));

    dataObject.forEach((rec) => {
      const interest = Number(rec?.interest);
      const principal = Number(rec?.principal);
      if (!Number.isFinite(interest) || !Number.isFinite(principal)) return;

      const bucket = Number((Math.ceil(interest / step) * step).toFixed(2));
      if (principal >= 0) {
        creditsByBucket[bucket] = (creditsByBucket[bucket] ?? 0) + principal;
      } else {
        debitsByBucket[bucket] = (debitsByBucket[bucket] ?? 0) + Math.abs(principal);
      }
    });

    const sortedBuckets = Array.from(
      new Set([
        ...Object.keys(creditsByBucket).map(Number),
        ...Object.keys(debitsByBucket).map(Number),
      ]),
    ).sort((a, b) => a - b);

    const positiveData = sortedBuckets.map((b) => creditsByBucket[b] ?? 0);
    const negativeData = sortedBuckets.map((b) => debitsByBucket[b] ?? 0);

    this.barChartData = {
      labels: sortedBuckets.map((b) => b.toFixed(2)),
      datasets: [
        {
          data: positiveData,
          label: 'Credits',
          backgroundColor: '#AB47BC',
          hoverBackgroundColor: '#8E24AA',
          borderColor: '#BA68C8',
          borderWidth: 1,
        },
        {
          data: negativeData,
          label: 'Debits',
          backgroundColor: '#FFA726',
          hoverBackgroundColor: '#FB8C00',
          borderColor: '#FFB74D',
          borderWidth: 1,
        },
      ],
    };
  }
}
