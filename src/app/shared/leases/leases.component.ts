import { Component, ElementRef, Input, OnInit, ViewChild } from '@angular/core';
import { CommonService } from '../../services/common.service';
import { LeaseService } from '../../services/lease.service';
import {
  CalculationResult,
  ClosedTransaction,
  LeaseClient,
} from '../../models/lease-client.model';
import { AlertController, IonItemSliding } from '@ionic/angular';
import { CalculationService } from '../../services/calculation.service';
import { ShareContentService } from '../../services/share-content.service';
import { NgForm } from '@angular/forms';

@Component({
  selector: 'app-leases',
  templateUrl: './leases.component.html',
  styleUrls: ['./leases.component.scss'],
  standalone: false,
})
export class LeasesComponent implements OnInit {
  @ViewChild('notesSection') notesSection: ElementRef;
  @ViewChild('formRef') formRef: NgForm;
  @Input() theme: string;
  @Input() openCalculator = false;

  today: string;
  rawDate = new Date();
  pendingYears: Array<number> = [];
  leaseClients: Array<LeaseClient> = [];
  activeLease: LeaseClient = null;
  isHistoryOpen = false;
  isNewTransaction = false;
  calculationResults: Array<CalculationResult> = [];
  finalAmount = 0;
  showLeaseCalculatedData = false;
  editingMode = false;
  editingIndex: number | null = null;

  constructor(
    private commonService: CommonService,
    private leaseService: LeaseService,
    private calculationService: CalculationService,
    private alertController: AlertController,
    private shareContentService: ShareContentService,
  ) {}

  ngOnInit() {
    this.today = this.commonService.today;
    this.initializeYearOptions();
    this.getLeaseClients();
  }

  initializeYearOptions() {
    const currentYear = this.leaseService.getCurrentLeaseYear(new Date());
    this.pendingYears = Array.from({ length: 5 }, (_, i) => currentYear - i);
  }

  getLeaseClients() {
    return this.leaseService
      .getLeaseClients()
      .then((leases) => {
        this.leaseClients = (Array.isArray(leases) ? [...leases] : []).sort(
          (a, b) => (a.lastPaidYear ?? 0) - (b.lastPaidYear ?? 0),
        );
        if (this.leaseClients.length > 0 && !this.openCalculator) {
          this.activeLease = this.activeLease ?? this.leaseClients[0];
          this.isHistoryOpen = true;
        } else {
          this.activeLease = this.activeLease ?? this.createLeaseClient();
          this.isHistoryOpen = false;
          this.isNewTransaction = true;
        }
      })
      .catch(() => {
        this.leaseClients = [];
        this.commonService.presentToast(
          'Failed to load leases.',
          'failedToastClass',
          'alert-outline',
        );
      });
  }

  private resetCalculationState() {
    this.calculationResults = [];
    this.finalAmount = 0;
    this.showLeaseCalculatedData = false;
    this.editingMode = false;
  }

  private resetLeaseViewState() {
    this.isNewTransaction = false;
    this.isHistoryOpen = false;
    this.resetCalculationState();
  }

  initNewLease() {
    this.resetLeaseViewState();
    this.isNewTransaction = true;
    this.isHistoryOpen = false;
    this.activeLease = this.createLeaseClient();
  }

  async deleteActiveLease(index?: number) {
    const alert = await this.alertController.create({
      header: 'Delete Lease?',
      message: 'Are you sure you want to delete this lease?',
      cssClass: 'alertStyle',
      buttons: [
        {
          text: 'Delete',
          cssClass: 'bg-danger',
          handler: () => this.deleteActiveLeaseHandler(index),
        },
        {
          text: 'Cancel',
          role: 'cancel',
        },
      ],
    });

    await alert.present();
  }

  async deleteActiveLeaseHandler(index?: number) {
    if (!this.activeLease) return;
    const leaseId = this.activeLease.id;
    index = index ?? this.leaseClients.findIndex((x) => x.id == leaseId);

    try {
      await this.leaseService.deleteLeaseClient(leaseId);
      if (index >= 0) {
        this.leaseClients.splice(index, 1);
      }

      this.activeLease = null;
      this.resetLeaseViewState();

      this.commonService.presentToast(
        'Lease deleted successfully',
        'successToastClass',
        'trash-outline',
      );
    } catch {
      this.commonService.presentToast(
        'Failed to delete lease.',
        'failedToastClass',
        'alert-outline',
      );
    }
  }

  createLeaseClient(): LeaseClient {
    const lastYear =
      Number(this.pendingYears[0]) || this.leaseService.getCurrentLeaseYear();

    return {
      id: Date.now(),
      acres: null as number,
      name: '',
      lastPaidYear: lastYear,
      transactions: [
        {
          amountPerAcre: null as number,
          interest: 1.5,
          startDate: `${lastYear}-07-01`,
        },
      ],
      endDate: this.today,
      closedTrans: [],
      notes: '',
    };
  }

  setActiveLease(client: LeaseClient) {
    const isSameClient = this.activeLease?.id == client.id;
    this.activeLease = isSameClient ? null : client;
    this.isNewTransaction = false;
    this.isHistoryOpen = !isSameClient;
    this.showLeaseCalculatedData = false;
  }

  private computeCalculationResults(
    lease: LeaseClient,
  ): { results: Array<CalculationResult>; total: number } | null {
    if (
      !lease ||
      !Array.isArray(lease.transactions) ||
      lease.transactions.length === 0
    ) {
      return null;
    }

    const acres = Number(lease.acres);
    if (!Number.isFinite(acres) || acres <= 0 || !lease.endDate) {
      return null;
    }

    const results: Array<CalculationResult> = [];
    let total = 0;

    for (const trxn of lease.transactions) {
      const amountPerAcre = Number(trxn.amountPerAcre);
      const interestRate = Number(trxn.interest);
      if (
        !Number.isFinite(amountPerAcre) ||
        !Number.isFinite(interestRate) ||
        !trxn.startDate
      ) {
        return null;
      }

      const principal = acres * amountPerAcre;
      const timePeriod = this.calculationService.calculateTimePeriod(
        trxn.startDate.toString(),
        lease.endDate.toString(),
      );

      if (Number.isNaN(timePeriod.tm)) {
        return null;
      }

      // Interest = (P * R * T_months) / 100
      const interest = (principal * interestRate * timePeriod.tm) / 100;
      const totalAmount = principal + interest;

      results.push({
        year: this.getYearFromDate(trxn.startDate),
        principal: principal,
        amountPerAcre: amountPerAcre,
        interestRate: interestRate,
        startDate: trxn.startDate,
        endDate: lease.endDate,
        timePeriod: timePeriod,
        interest: interest,
        totalAmount: totalAmount,
      });

      total += totalAmount;
    }

    return { results, total };
  }

  calculateLease(formRef) {
    if (!formRef.valid) return;

    formRef.form.markAsPristine();

    this.activeLease.name = formRef.value.name || 'Unknown';
    this.activeLease.acres = Number(formRef.value.acres);
    this.activeLease.endDate = formRef.value.endDate;
    this.activeLease.notes = formRef.value.notes ?? '';
    this.activeLease.lastPaidYear = formRef.value.lastPaidYear
      ? Number(formRef.value.lastPaidYear)
      : null;

    const computed = this.computeCalculationResults(this.activeLease);
    if (!computed) {
      this.showLeaseCalculatedData = false;
      this.commonService.presentToast(
        'End date must be on or after start date.',
        'failedToastClass',
        'alert-circle',
      );
      return;
    }

    this.calculationResults = computed.results;
    this.finalAmount = computed.total;

    this.showLeaseCalculatedData = true;
    this.commonService.presentToast(
      'Calculations completed successfully',
      'successToastClass',
      'calculator-outline',
    );
  }

  cancelTransaction() {
    this.isNewTransaction = false;
    this.isHistoryOpen = !!this.activeLease?.closedTrans?.length;
    this.resetCalculationState();
  }

  currencyFormatter(value: number) {
    return this.commonService.formatCurrency(value);
  }

  removeTransactionInput(index: number) {
    this.activeLease.transactions.splice(index, 1);
    this.invalidateCalculations();
  }

  onCalculationInputChange() {
    this.invalidateCalculations();
  }

  private invalidateCalculations() {
    this.calculationResults = [];
    this.finalAmount = 0;
    this.showLeaseCalculatedData = false;
  }

  determineLastPaidYear() {
    const trans = this.activeLease?.closedTrans?.[0] || null;
    if (trans) {
      return this.getYearFromDate(trans.startDate).toString();
    }
    return this.leaseService.getCurrentLeaseYear().toString();
  }

  getYearFromDate(date) {
    return new Date(date).getFullYear();
  }

  adjustTextareaHeight(event) {
    event.target.style.height = 0;
    event.target.style.height = `${event.target.scrollHeight}px`;
  }

  resetTextareaHeight() {
    setTimeout(() => {
      this.notesSection.nativeElement.style.height = `${this.notesSection.nativeElement.scrollHeight}px`;
    });
  }

  toggleHistoryVisibility() {
    this.isHistoryOpen = !this.isHistoryOpen;
  }

  setFirstStartDate(event) {
    if (!this.activeLease) return;

    const presentTransactions = Array.isArray(this.activeLease.transactions)
      ? this.activeLease.transactions
      : [];
    this.activeLease.transactions = [];

    let targetYear = +event.target.value;
    const fallbackTransaction = presentTransactions[0] || {
      amountPerAcre: 0,
      interest: 1.5,
      startDate: `${targetYear}-07-01`,
    };

    for (; targetYear <= this.pendingYears[0]; targetYear++) {
      const existingTransaction = presentTransactions.find(
        (x) => targetYear == this.getYearFromDate(x.startDate),
      );

      if (existingTransaction) {
        this.activeLease.transactions.push({
          ...existingTransaction,
          startDate: `${targetYear}-07-01`,
        });
      } else {
        this.activeLease.transactions.push({
          ...fallbackTransaction,
          startDate: `${targetYear}-07-01`,
        });
      }
    }
    this.invalidateCalculations();
  }

  addTransactionInput() {
    if (!this.activeLease) return;

    this.activeLease.transactions = this.activeLease.transactions || [];
    const lastTrans =
      this.activeLease.transactions[this.activeLease.transactions.length - 1] ||
      this.activeLease.closedTrans?.[0];
    const lastYear = this.getYearFromDate(
      lastTrans?.startDate || this.rawDate.toDateString(),
    );
    this.activeLease.transactions.push({
      amountPerAcre: lastTrans?.amountPerAcre || 0,
      interest: lastTrans?.interest || 1.5,
      startDate: `${lastYear + 1}-07-01`,
    });
    this.invalidateCalculations();
  }

  async finalizePayment() {
    if (!this.activeLease) return;

    if (!this.showLeaseCalculatedData || this.formRef?.dirty) {
      this.invalidateCalculations();
      this.commonService.presentToast(
        'Please calculate again after changing lease details.',
        'failedToastClass',
        'alert-circle',
      );
      return;
    }

    if (this.formRef?.value) {
      this.activeLease.name =
        this.formRef.value.name || this.activeLease.name || 'Unknown';
      if (
        this.formRef.value.acres !== undefined &&
        this.formRef.value.acres !== null &&
        this.formRef.value.acres !== ''
      ) {
        this.activeLease.acres = Number(this.formRef.value.acres);
      }
      if (this.formRef.value.endDate) {
        this.activeLease.endDate = this.formRef.value.endDate;
      }
      if (this.formRef.value.notes !== undefined) {
        this.activeLease.notes = this.formRef.value.notes ?? '';
      }
      if (
        this.formRef.value.lastPaidYear !== undefined &&
        this.formRef.value.lastPaidYear !== null &&
        this.formRef.value.lastPaidYear !== ''
      ) {
        this.activeLease.lastPaidYear = Number(this.formRef.value.lastPaidYear);
      }
    }

    const computed = this.computeCalculationResults(this.activeLease);
    if (!computed) {
      this.invalidateCalculations();
      this.commonService.presentToast(
        'Error: Invalid lease inputs or dates. Please recalculate.',
        'failedToastClass',
        'alert-circle',
      );
      return;
    }

    this.calculationResults = computed.results;
    this.finalAmount = computed.total;

    const nextClosedTrans: ClosedTransaction[] = this.editingMode
      ? []
      : [...(this.activeLease.closedTrans ?? [])];

    computed.results.forEach((calculation, i) => {
      const trans = this.activeLease.transactions[i];
      nextClosedTrans.push({
        amountPerAcre: Number(trans.amountPerAcre),
        interestRate: Number(trans.interest),
        startDate: trans.startDate,
        endDate: this.activeLease.endDate,
        acres: Number(this.activeLease.acres),
        timePeriod: calculation.timePeriod,
        principal: calculation.principal,
        interest: calculation.interest,
        totalAmount: calculation.totalAmount,
        year: calculation.year,
      });
    });

    nextClosedTrans.sort((a, b) => b.year - a.year);
    const updatedLease: LeaseClient = {
      ...this.activeLease,
      closedTrans: nextClosedTrans,
      transactions: [],
      lastPaidYear: nextClosedTrans[0]?.year ?? this.activeLease.lastPaidYear,
    };

    try {
      await this.leaseService.saveLeaseClients(updatedLease);
      this.activeLease = updatedLease;
      this.resetCalculationState();
      this.isHistoryOpen = true;
      this.isNewTransaction = false;
      this.editingMode = false;
      await this.getLeaseClients();
      this.commonService.presentToast(
        'Payment saved successfully',
        'successToastClass',
        'checkmark-circle-outline',
      );
    } catch {
      this.commonService.presentToast(
        'Failed to save payment.',
        'failedToastClass',
        'alert-outline',
      );
    }
  }

  async editTransaction(slidingItem: IonItemSliding) {
    if (slidingItem) {
      slidingItem.close();
    }

    this.editingMode = true;
    this.activeLease.transactions = this.activeLease.closedTrans.map((x) => {
      return {
        amountPerAcre: x.amountPerAcre,
        interest: x.interestRate,
        startDate: x.startDate,
      };
    });

    this.isHistoryOpen = false;
    this.showLeaseCalculatedData = false;
    this.isNewTransaction = true;
  }

  async deleteTransaction(index: number, slidingItem?: IonItemSliding) {
    if (slidingItem) {
      slidingItem.close();
    }
    const alert = await this.alertController.create({
      header: 'Delete Transaction?',
      message: 'Are you sure you want to delete this transaction?',
      cssClass: 'alertStyle',
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
        },
        {
          text: 'Delete',
          cssClass: 'bg-danger',
          handler: async () => {
            const nextClosedTrans = [...(this.activeLease.closedTrans ?? [])];
            nextClosedTrans.splice(index, 1);
            const sortedClosed = [...nextClosedTrans].sort(
              (a, b) => b.year - a.year,
            );
            const updatedLease: LeaseClient = {
              ...this.activeLease,
              closedTrans: sortedClosed,
              lastPaidYear: sortedClosed[0]?.year ?? null,
            };
            try {
              await this.leaseService.saveLeaseClients(updatedLease);
              this.activeLease = updatedLease;
              await this.getLeaseClients();
              this.commonService.presentToast(
                'Transaction deleted successfully',
                'successToastClass',
                'trash-outline',
              );
            } catch {
              this.commonService.presentToast(
                'Failed to delete transaction.',
                'failedToastClass',
                'alert-outline',
              );
            }
          },
        },
      ],
    });

    await alert.present();
  }

  async shareResults() {
    const clipboardText = this.formatResultsForSharing();
    await this.shareContentService.shareText(clipboardText);
  }

  yearSep = (y) => `--------Year : ${y}--------`;

  formatResultsForSharing() {
    const separator = `------------------------------`;
    const lines: string[] = [
      `Name: ${this.activeLease.name}`,
      `Acres: ${this.activeLease.acres}`,
      '',
    ];

    this.calculationResults.forEach((result, i) => {
      const { y, m, d, tm } = result.timePeriod;
      const principal = this.activeLease.acres * result.amountPerAcre;

      lines.push(
        this.yearSep(result.year),
        `Principal : ${result.amountPerAcre} * ${this.activeLease.acres} = ${this.currencyFormatter(principal)}`,
        `Interest rate : ${result.interestRate}%`,
        ``,
        `Start date: ${this.formatDate(result.startDate)}`,
        `End date: ${this.formatDate(result.endDate)}`,
        `Duration : ${y}y ${m}m ${d}d`,
        `in months : ${tm.toFixed(2)}`,
        ``,
        `Interest: ${this.currencyFormatter(result.interest)}`,
        `Total ${i + 1}: ${this.currencyFormatter(result.totalAmount)}`,
        '',
      );
    });

    lines.push(
      separator,
      `Final amount: ${this.currencyFormatter(this.finalAmount)}`,
      separator,
      `https://clida3.web.app/calculator2`,
    );

    return lines.join('\n');
  }

  async shareActiveLease(
    transaction: ClosedTransaction,
    slidingItem?: IonItemSliding,
  ) {
    const separator = '------------------------------';
    const { name, acres } = this.activeLease;
    const {
      year,
      amountPerAcre,
      interestRate,
      startDate,
      endDate,
      interest,
      totalAmount,
      timePeriod: { y, m, d, tm },
    } = transaction;

    const principal = acres * amountPerAcre;

    const lines: string[] = [
      `Name: ${name}`,
      `Acres: ${acres}`,
      '',
      this.yearSep(year),
      `Principal : ${amountPerAcre} * ${acres} = ${this.currencyFormatter(principal)}`,
      `Interest rate : ${interestRate}%`,
      '',
      `Start date: ${this.formatDate(startDate)}`,
      `End date: ${this.formatDate(endDate)}`,
      `Duration : ${y}y ${m}m ${d}d`,
      `in months : ${tm.toFixed(2)}`,
      '',
      `Interest: ${this.currencyFormatter(interest)}`,
      separator,
      `Final amount: ${this.currencyFormatter(totalAmount)}`,
      separator,
    ];

    const clipboardText = lines.join('\n');
    await this.shareContentService.shareText(clipboardText);
    slidingItem?.close();
  }

  formatDate(date: string | Date): string {
    if (!date) return '';
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return date;
    }
    return new Date(date)
      .toLocaleDateString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
      .split('/')
      .reverse()
      .join('-');
  }

  addNewTransaction() {
    if (!this.activeLease) return;

    this.isNewTransaction = true;
    this.isHistoryOpen = false;

    const lastTrans = this.activeLease.closedTrans?.[0];
    this.activeLease.transactions = [];

    if (!lastTrans) {
      this.activeLease.transactions.push({
        amountPerAcre: 0,
        interest: 1.5,
        startDate: `${this.pendingYears[0]}-07-01`,
      });
      this.activeLease.endDate = this.today;
      this.resetTextareaHeight();
      return;
    }

    let lastYear = this.getYearFromDate(lastTrans.startDate);

    if (lastYear >= this.pendingYears[0]) {
      this.activeLease.transactions.push({
        amountPerAcre: lastTrans.amountPerAcre,
        interest: lastTrans.interestRate,
        startDate: `${this.pendingYears[0]}-07-01`,
      });
    }

    while (lastYear < this.pendingYears[0]) {
      lastYear++;
      this.activeLease.transactions.push({
        amountPerAcre: lastTrans.amountPerAcre,
        interest: lastTrans.interestRate,
        startDate: `${lastYear}-07-01`,
      });
    }

    this.activeLease.endDate = this.today;
    this.resetTextareaHeight();
  }
}
