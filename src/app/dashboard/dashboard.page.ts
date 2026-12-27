import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { DataBaseService } from '../services/data-base.service';
import { CalculationService } from '../services/calculation.service';
import { CommonService } from '../services/common.service';
import { LoggingService } from '../services/logging.service';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';
import { FirebaseService } from '../services/firebase.service';
import { LeaseService } from '../services/lease.service';
import { LeaseClient } from '../models/lease-client.model';
import { DashPref } from '../models/dashboard.model';
import {
  CHART_GROUPS,
  CHART_TABS,
  CUSTOMIZE_SECTIONS,
  DEFAULT_DASH_PREF,
  OPERATION_BADGE_MAP,
} from './dashboard.constants';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  standalone: false,
})
export class DashboardPage implements OnInit, OnDestroy {
  recTransPage = 1;
  upTransPage = 1;
  cliSumPage = 1;
  topEarPage = 1;
  totalArray = [];
  isd = Intl.NumberFormat('en-IN');
  array1: any[] = [];
  array2: any[] = [];
  math;
  totalClients: Array<any>;
  topEarners: any[] = [];
  timeGridIcon = 'arrow-down-outline';
  principalGridIcon = 'arrow-down-outline';
  topEarGridIcon = 'arrow-down-outline';
  selectedYearFilter = '0';
  hideSkeletonText = false;
  theme: string;
  @ViewChild('modal') modal: any;
  @ViewChild('selectYear') selectYearRef: any;
  @ViewChild('scrollableContainer')
  scrollableContainer!: ElementRef;
  @ViewChild('toggleDashSection') toggleDashSection;
  @ViewChild('chart1') chart1!: ElementRef;
  @ViewChild('chart2') chart2!: ElementRef;
  @ViewChild('chart3') chart3!: ElementRef;
  @ViewChild('chart4') chart4!: ElementRef;
  leaseClients: LeaseClient[] | null = null;

  visibleChartIndex = 0; // 0: Line, 1: Pie, 2: Top Clients, 3: Interest
  nextChartIcon = 'pie-chart-sharp'; // Default next is pie
  scrollTimeout: any;
  ignoreScrollUntil = 0;
  logData: any[] = [];
  dashPref: DashPref = { ...DEFAULT_DASH_PREF };
  readonly customizeSections = CUSTOMIZE_SECTIONS;
  readonly chartTabs = CHART_TABS;
  readonly chartGroups = CHART_GROUPS;

  get visibleChartGroup(): number {
    return Math.floor(this.visibleChartIndex / 2);
  }
  user: any = null;
  private authUnsubscribe: (() => void) | null = null;
  private logLoadTimeout: any;

  constructor(
    private dataBaseService: DataBaseService,
    private calculationService: CalculationService,
    private commonService: CommonService,
    private loggingService: LoggingService,
    private firebaseService: FirebaseService,
    private leaseService: LeaseService,
  ) {
    this.math = Math;
  }

  ngOnInit() {
    this.authUnsubscribe = this.firebaseService.onAuthStateChanged((user) => {
      this.user = user ?? null;
    });
  }

  ionViewWillEnter() {
    this.hideSkeletonText = false;

    this.loadDashboardData();

    this.theme = this.commonService.getTheme();
    this.dashPref = LocalStorageUtils.getItem(localStorConsts.dashPref) || {
      ...DEFAULT_DASH_PREF,
    };

    this.logData = this.loggingService.formatLogDataForUI();
  }

  loadDashboardData() {
    this.dataBaseService
      .getAllClientsDataWithKeys()
      .then((res) => {
        this.totalClients = this.filterOpenData(res);
        this.totalArray = [];
        this.getTotalArray(this.totalClients);
        this.sortByPrincipal(this.principalGridIcon === 'arrow-down-outline');
        this.sortByTimePeriod(this.timeGridIcon === 'arrow-down-outline');
        this.sortByTopEarnings(this.topEarGridIcon === 'arrow-down-outline');
        this.hideSkeletonText = true;
      })
      .catch((err) => {
        console.error('Error loading dashboard clients:', err);
        this.totalClients = [];
        this.totalArray = [];
        this.hideSkeletonText = true;
        this.commonService.presentToast(
          'Failed to load clients data.',
          'failedToastClass',
          'alert-outline',
        );
      });

    this.leaseService
      .getLeaseClients()
      .then((leases) => {
        this.leaseClients = leases;
      })
      .catch((err) => {
        console.error('Error loading dashboard leases:', err);
        this.leaseClients = [];
        this.commonService.presentToast(
          'Failed to load leases data.',
          'failedToastClass',
          'alert-outline',
        );
      });
  }

  trackData(index, client) {
    return client.key;
  }

  filterOpenData(res) {
    return res.filter((ele) => {
      ele.data.data = ele.data.data.filter((record) => !record.closedOn);
      return ele.data.data.length;
    });
  }

  getTotalArray(response) {
    this.totalArray = response.map((client) => {
      const name = client.data.name;
      const key = client.key;
      let totalPrincipal = 0;
      let greaterTimePeriod = 0;
      let totalInterest = 0;
      let totalEarnings = 0;

      client.data.data.forEach((record) => {
        const timeObject = this.calculationService.calculateTimePeriod(
          record.startDate,
        );
        const totalRecInterest = this.calculationService.getTotalInterestAmount(
          {
            principal: record.principal,
            rate: record.interest,
            startDate: record.startDate,
          },
        );

        totalPrincipal += record.principal;
        totalInterest += totalRecInterest;
        totalEarnings += (record.principal * record.interest) / 100;

        if (timeObject.tm > greaterTimePeriod) {
          greaterTimePeriod = timeObject.tm;
        }
      });

      return {
        key,
        name,
        totalPrincipal,
        totalInterest,
        totalEarnings,
        greaterTimePeriod,
        finalAmount: totalPrincipal + totalInterest,
      };
    });
  }

  sortByPrincipal(value) {
    this.array1 = [...this.totalArray]
      .filter((rec) => rec.finalAmount !== 0)
      .sort((a, b) => {
        const keyA = a.totalPrincipal;
        const keyB = b.totalPrincipal;
        return value ? keyB - keyA : keyA - keyB;
      });
  }

  sortByTimePeriod(value) {
    this.array2 = [...this.totalArray].sort((a, b) => {
      const keyA = a.greaterTimePeriod;
      const keyB = b.greaterTimePeriod;
      return value ? keyB - keyA : keyA - keyB;
    });
  }

  sortByTopEarnings(value) {
    this.topEarners = [...this.totalArray]
      .filter((rec) => rec.finalAmount !== 0)
      .sort((a, b) => {
        const keyA = a.totalEarnings;
        const keyB = b.totalEarnings;
        return value ? keyB - keyA : keyA - keyB;
      });
  }

  getTotalPrincipalAmount() {
    return this.totalArray.reduce(
      (prev, curr) => prev + curr.totalPrincipal,
      0,
    );
  }

  getEarnings() {
    return Math.round(
      this.totalArray.reduce((prev, curr) => prev + curr.totalEarnings, 0),
    );
  }

  getFinalAmount() {
    return Math.round(
      this.totalArray.reduce((prev, curr) => prev + curr.finalAmount, 0),
    );
  }

  getClientsDetailsPageUrl(key) {
    return 'client-details/' + key;
  }

  getOperationBadge(operation: string) {
    return (
      OPERATION_BADGE_MAP[operation] ?? {
        label: operation || 'Update',
        badgeClass: 'bg-secondary-subtle text-secondary-emphasis',
      }
    );
  }

  sortTopEarGridChange() {
    if (this.topEarGridIcon === 'arrow-down-outline') {
      this.topEarGridIcon = 'arrow-up-outline';
      this.sortByTopEarnings(false);
    } else {
      this.topEarGridIcon = 'arrow-down-outline';
      this.sortByTopEarnings(true);
    }
  }

  sortTimeGridChange() {
    if (this.timeGridIcon === 'arrow-down-outline') {
      this.timeGridIcon = 'arrow-up-outline';
      this.sortByTimePeriod(false);
    } else {
      this.timeGridIcon = 'arrow-down-outline';
      this.sortByTimePeriod(true);
    }
  }

  openYearFilter() {
    this.selectYearRef?.open?.();
  }

  sortPrincipalGridChange() {
    if (this.principalGridIcon === 'arrow-down-outline') {
      this.principalGridIcon = 'arrow-up-outline';
      this.sortByPrincipal(false);
    } else {
      this.principalGridIcon = 'arrow-down-outline';
      this.sortByPrincipal(true);
    }
  }

  toggleDashPref(prop) {
    this.dashPref[prop] = !this.dashPref[prop];

    setTimeout(() => {
      this.toggleDashSection.el.scrollIntoView({
        inline: 'center',
        block: 'center',
      });
    });
    LocalStorageUtils.setItem(localStorConsts.dashPref, this.dashPref);
  }

  toggleChart() {
    const nextIndex = (this.visibleChartIndex + 1) % 4;
    this.segmentChanged(nextIndex);
  }

  segmentChanged(index: number) {
    this.visibleChartIndex = index;
    this.ignoreScrollUntil = Date.now() + 450;
    this.scrollToChart(index);
    this.updateIcon();
  }

  scrollToChart(index: number) {
    const charts = [this.chart1, this.chart2, this.chart3, this.chart4];
    const el = charts[index] ?? this.chart1;
    const container = this.scrollableContainer?.nativeElement as
      | HTMLElement
      | undefined;
    const target = el?.nativeElement as HTMLElement | undefined;

    if (container && target) {
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      const containerRect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const delta = targetRect.left - containerRect.left;

      container.scrollTo({
        left: Math.max(0, container.scrollLeft + delta),
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    }
  }

  updateIcon() {
    // Logic: Button shows "Next" chart icon
    // If 0 (Line) -> Next is Pie (1) -> 'pie-chart-sharp'
    // If 1 (Pie) -> Next is Top (2) -> 'bar-chart-sharp'
    // If 2 (Top) -> Next is Interest (3) -> 'podium-sharp' // or 'stats-chart-sharp' depending on preference
    // If 3 (Interest) -> Next is Line (0) -> 'stats-chart-sharp' // Line icon

    const nextIndex = (this.visibleChartIndex + 1) % 4;
    switch (nextIndex) {
      case 0:
        this.nextChartIcon = 'stats-chart-sharp';
        break;
      case 1:
        this.nextChartIcon = 'pie-chart-sharp';
        break;
      case 2:
        this.nextChartIcon = 'bar-chart-sharp';
        break;
      case 3:
        this.nextChartIcon = 'cellular-sharp';
        break; // cellular looks like histogram/signal
    }
  }

  onScroll() {
    clearTimeout(this.scrollTimeout);
    this.scrollTimeout = setTimeout(() => {
      if (!this.scrollableContainer) return;
      if (Date.now() < this.ignoreScrollUntil) return;

      const container = this.scrollableContainer.nativeElement;
      // const scrollCenter = container.scrollLeft + (container.offsetWidth / 2);

      const charts = [this.chart1, this.chart2, this.chart3, this.chart4];
      let closestIndex = this.visibleChartIndex;
      let minDistance = Number.MAX_VALUE;

      const containerRect = container.getBoundingClientRect();

      charts.forEach((chart, index) => {
        if (!chart || !chart.nativeElement) return;
        const rect = chart.nativeElement.getBoundingClientRect();
        const dist = Math.abs(rect.left - containerRect.left);

        if (dist < minDistance) {
          minDistance = dist;
          closestIndex = index;
        }
      });

      if (this.visibleChartIndex !== closestIndex) {
        this.visibleChartIndex = closestIndex;
        this.updateIcon();
      }
    }, 100); // Reduced timeout for better responsiveness
  }

  ionViewWillLeave() {
    clearTimeout(this.logLoadTimeout);
    clearTimeout(this.scrollTimeout);
    if (this.modal) this.modal.dismiss();
  }

  ngOnDestroy() {
    clearTimeout(this.logLoadTimeout);
    clearTimeout(this.scrollTimeout);
    this.authUnsubscribe?.();
    this.authUnsubscribe = null;
  }
}
