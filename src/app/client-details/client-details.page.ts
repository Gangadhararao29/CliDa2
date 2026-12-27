import { Component, OnDestroy, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IonAccordionGroup } from '@ionic/angular';
import { ClientDataViewComponent } from './client-data-view/client-data-view.component';

import { CalculationService } from '../services/calculation.service';
import { CommonService } from '../services/common.service';
import { DataBaseService } from '../services/data-base.service';
import { ShareContentService } from '../services/share-content.service';
import { Subscription } from 'rxjs';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';

@Component({
  selector: 'app-client-details',
  templateUrl: './client-details.page.html',
  styleUrls: ['./client-details.page.scss'],
  standalone: false,
})
export class ClientDetailsPage implements OnDestroy {
  @ViewChild(IonAccordionGroup, { static: true })
  accordionGroup: IonAccordionGroup;
  @ViewChildren(ClientDataViewComponent)
  clientDataViews: QueryList<ClientDataViewComponent>;
  client: { id: string; name: string; data: any[] };
  clientNotFound = false;
  clientId: any;
  today: string;
  isd = Intl.NumberFormat('en-IN');
  showClosedData = false;
  hideSkeletonText: boolean;
  totalAmount = 0;
  theme: string;
  selectedChips = [];
  openedAccordion;
  isOldStyle = false;
  transactions = { active: 0, closed: 0 };
  pageRefreshSub: Subscription;

  onBulkApprove = () => this.bulkApproveHandler();
  onBulkDelete = () => this.bulkDeleteHandler();
  onBulkShare = () => this.bulkShareHandler();

  constructor(
    private activatedRoute: ActivatedRoute,
    private router: Router,
    private dataBaseService: DataBaseService,
    private commonService: CommonService,
    private calculationService: CalculationService,
    private shareContentService: ShareContentService,
  ) {}

  ionViewWillEnter() {
    this.today = this.commonService.today;
    this.selectedChips = [];
    this.openedAccordion = undefined;
    this.hideSkeletonText = false;
    this.clientNotFound = false;
    this.theme = this.commonService.getTheme();
    this.clientId = this.activatedRoute.snapshot.params.key;
    this.isOldStyle =
      LocalStorageUtils.getStringItem(localStorConsts.isOldStyle) === 'true';

    this.dataBaseService
      .getClientByKey(this.clientId)
      .then((res) => {
        if (!res) {
          this.clientNotFound = true;
          this.client = { id: this.clientId, name: 'Data not found', data: [] };
        } else {
          this.client = { ...res, id: this.clientId };
        }
        this.updateDependencies(this.client);
        this.hideSkeletonText = true;
      })
      .catch(() => {
        this.clientNotFound = true;
        this.client = { id: this.clientId, name: 'Data not found', data: [] };
        this.hideSkeletonText = true;
      });

    this.pageRefreshSub?.unsubscribe();
    this.pageRefreshSub = this.commonService.pageRefreshEmitter.subscribe(
      (newClient) => {
        if (newClient?.data && (!newClient.id || newClient.id === this.clientId)) {
          this.client = { ...newClient, id: this.clientId };
          this.updateDependencies(this.client);
        }
      },
    );
  }

  updateDependencies(res) {
    this.transactions = { active: 0, closed: 0 };
    this.totalAmount = 0;
    res.data.forEach((detail) => {
      if (detail.closedOn) {
        this.transactions.closed += 1;
      } else {
        this.totalAmount += detail.principal;
        this.transactions.active += 1;
      }
    });
  }

  calculateInterest(data) {
    return this.calculationService.getTotalInterestAmount(
      {
        principal: data.principal,
        rate: data.interest,
        startDate: data.startDate,
      },
      data.closedOn || this.today,
    );
  }

  getColor(detail) {
    if (detail?.closedOn) {
      return 'success';
    }
    const { tm } = this.calculationService.calculateTimePeriod(
      detail?.startDate,
    );
    if (tm >= 30) {
      return 'danger';
    } else if (tm >= 24) {
      return 'warning';
    } else if (tm >= 12) {
      return 'primary';
    } else {
      return 'dark';
    }
  }

  ionViewWillLeave() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    this.clientDataViews?.forEach((view) => view.dismissModal());
    this.pageRefreshSub?.unsubscribe();
  }

  ngOnDestroy() {
    this.pageRefreshSub?.unsubscribe();
  }

  toggleClosedData() {
    this.showClosedData = !this.showClosedData;
  }

  onChipClick(data) {
    const isChipSelectedIndex = this.selectedChips.findIndex(
      (chip) => chip.id === data.id,
    );

    if (isChipSelectedIndex !== -1) {
      this.selectedChips.splice(isChipSelectedIndex, 1);
    } else {
      const calculatedObj = {
        id: data.id,
        principal: data.principal,
        interest: this.calculateInterest(data),
      };
      this.selectedChips.push(calculatedObj);
    }
  }

  accordionCleanUp() {
    this.accordionGroup.value = undefined;
    this.openedAccordion = undefined;
  }

  toggleTotalChips() {
    const totalRows = this.client.data.filter((record) => !record.closedOn);
    if (totalRows.length !== this.selectedChips.length) {
      this.selectedChips = [];
      totalRows.forEach((rec) => this.onChipClick(rec));
    } else {
      this.selectedChips = [];
    }
  }

  isChipSelected(id) {
    return this.selectedChips.find((chip) => chip.id == id) ? true : false;
  }

  onCheckBoxClick(event, data) {
    event.stopPropagation();
    this.onChipClick(data);
  }

  accordionGroupChange(event: CustomEvent) {
    const rawValue = event.detail?.value;
    if (rawValue === '' || rawValue === null || rawValue === undefined) {
      this.openedAccordion = undefined;
      return;
    }
    const value = Number(rawValue);
    this.openedAccordion = Number.isFinite(value) ? value : undefined;
  }

  selectRecord(id) {
    if (id !== this.openedAccordion) {
      this.openedAccordion = id;
      this.accordionGroup.value = id;
    } else {
      this.openedAccordion = undefined;
      this.accordionGroup.value = undefined;
    }
  }

  toggleLayout() {
    this.isOldStyle = !this.isOldStyle;
    LocalStorageUtils.setStringItem(
      localStorConsts.isOldStyle,
      this.isOldStyle.toString(),
    );
  }

  // async bulkApprove() {
  //   if (this.selectedChips.length === 0) return;

  //   const alert = await this.alertController.create({
  //     header: 'Bulk Approve',
  //     message: `Are you sure you want to approve/close ${this.selectedChips.length} selected transactions?`,
  //     cssClass: 'alertStyle',
  //     buttons: [
  //       {
  //         text: 'Approve All',
  //         cssClass: 'bg-success',
  //         handler: () => this.bulkApproveHandler(),
  //       },
  //       {
  //         text: 'Cancel',
  //         role: 'cancel',
  //       },
  //     ],
  //   });
  //   await alert.present();
  // }

  // async bulkDelete() {
  //   if (this.selectedChips.length === 0) return;

  //   const alert = await this.alertController.create({
  //     header: 'Bulk Delete',
  //     message: `Are you sure you want to PERMANENTLY delete ${this.selectedChips.length} selected transactions?`,
  //     cssClass: 'alertStyle',
  //     buttons: [
  //       {
  //         text: 'Delete All',
  //         cssClass: 'bg-danger',
  //         handler: () => this.bulkDeleteHandler(),
  //       },
  //       {
  //         text: 'Cancel',
  //         role: 'cancel',
  //       },
  //     ],
  //   });
  //   await alert.present();
  // }

  async bulkApproveHandler() {
    if (!this.client?.data?.length || !this.selectedChips.length) return;

    await this.commonService.presentLoading('Approving...');

    const clonedData = this.client.data.map((r) => ({ ...r }));
    const displayDate = this.today.split('-').reverse().join('/');
    let approvedCount = 0;

    this.selectedChips.forEach((chip) => {
      const record = clonedData.find((r) => r.id === chip.id);
      if (record && !record.closedOn) {
        record.closedOn = this.today;
        record.closedAmount =
          Math.round((Number(record.principal) + Number(chip.interest)) * 100) /
          100;
        record.bulkApproved = true;
        record.comments = record.comments
          ? record.comments + `\nClosed via bulk approve on ${displayDate}.`
          : `Closed via bulk approve on ${displayDate}.`;
        approvedCount += 1;
      }
    });

    if (approvedCount === 0) {
      await this.commonService.dismissLoading();
      this.commonService.presentToast(
        'Selected transactions are already closed.',
        'warningToastClass',
        'alert-circle-outline',
      );
      return;
    }

    try {
      await this.dataBaseService.bulkUpdateClientByKey(
        this.client.id,
        { ...this.client, data: clonedData },
        'approve',
      );
      this.client.data = clonedData.map(({ bulkApproved, ...rest }) => rest);
      this.selectedChips = [];
      this.updateDependencies(this.client);
      this.commonService.presentToast(
        `${approvedCount} transaction${approvedCount === 1 ? '' : 's'} approved`,
      );
    } catch {
      this.commonService.presentToast(
        'Failed to approve selected transactions.',
        'failedToastClass',
        'alert-outline',
      );
    } finally {
      await this.commonService.dismissLoading();
    }
  }

  async bulkDeleteHandler() {
    if (!this.client?.data?.length || !this.selectedChips.length) return;

    await this.commonService.presentLoading('Deleting...');

    const selectedIds = new Set(this.selectedChips.map((c) => c.id));
    const clonedData = this.client.data.map((record) =>
      selectedIds.has(record.id) ? { ...record, bulkDeleted: true } : { ...record },
    );

    try {
      await this.dataBaseService.bulkUpdateClientByKey(
        this.client.id,
        { ...this.client, data: clonedData },
        'delete',
      );
      this.client.data = clonedData
        .filter((record) => !record.bulkDeleted)
        .map(({ bulkDeleted, ...rest }) => rest);
      this.selectedChips = [];
      this.accordionCleanUp();
      this.updateDependencies(this.client);
      if (this.client.data.length < 1) {
        this.commonService.presentToast(
          'The client has been deleted completely.\nRedirecting to the Clients List tab.',
        );
        this.router.navigate(['clients-list']);
      } else {
        this.commonService.presentToast(
          'Selected transactions have been deleted successfully.',
        );
      }
    } catch {
      this.commonService.presentToast(
        'Failed to delete selected transactions.',
        'failedToastClass',
        'alert-outline',
      );
    } finally {
      await this.commonService.dismissLoading();
    }
  }

  currencyFormatter(value) {
    return this.commonService.formatCurrency(value);
  }

  bulkShareHandler() {
    const selectedIds = this.selectedChips.map((c) => c.id);
    const selectedRecords = this.client.data.filter((record) =>
      selectedIds.includes(record.id),
    );

    const outputLines = [];

    selectedRecords.forEach((rec) => this.insertLines(rec, outputLines));

    const separator = `------------------------------`;

    const totalPrincipal = this.selectedChips.reduce(
      (a, b) => a + b.principal,
      0,
    );
    const totalInterest = this.selectedChips.reduce(
      (a, b) => a + b.interest,
      0,
    );

    if (this.selectedChips.length > 1) {
      // outputLines.push(
      //   separator,
      //   `Final Principal : ${this.currencyFormatter(totalPrincipal || 0)}`,
      //   `Final Interest : ${this.currencyFormatter(totalInterest || 0)}`,
      //   separator,
      //   `Final Amount : ${this.currencyFormatter(totalPrincipal + totalInterest || 0)}`,
      //   separator,
      // );

      outputLines.push(
        'Final Summary',
        separator,
        `Principal : ${this.currencyFormatter(totalPrincipal || 0)}`,
        `Interest : ${this.currencyFormatter(totalInterest || 0)}`,
        separator,
        `Grand Total : ${this.currencyFormatter(totalPrincipal + totalInterest || 0)}`,
        separator,
      );
    }

    this.shareContentService.shareText(outputLines.join('\n'));
  }

  insertLines(rec, outputLines) {
    const { principal, interest, startDate } = rec;
    const endDate = rec.closedOn || this.today;

    const { y, m, d, tm } = this.calculationService.calculateTimePeriod(
      startDate,
      endDate,
    );

    const intArray = this.calculationService.calculateTotalInterest(
      {
        principal: principal,
        rate: interest,
        startDate: startDate,
      },
      endDate,
    );

    const finalInterest = intArray.reduce(
      (prev, curr) => prev + curr.intAmt,
      0,
    );

    const separator = `------------------------------`;

    outputLines.push(
      `Principal : ${this.currencyFormatter(principal)}`,
      `Interest rate : ${interest}`,
      `End date : ${endDate}`,
      `Start date : ${startDate}`,
      `${separator}`,
      `Time period : ${y}y ${m}m ${d}d`,
      // `${separator}`,
      `Time in months : ${tm.toFixed(2)}`,
    );

    if (intArray.length === 1) {
      const interestAmt = intArray[0].intAmt;

      outputLines.push(
        `Total interest : ${this.currencyFormatter(interestAmt)}`,
        `${separator}`,
        `Total amount : ${this.currencyFormatter(interestAmt + principal)}`,
      );
    } else {
      outputLines.push('Interest breakdown');
      intArray.forEach(({ start, end, intAmt }) => {
        outputLines.push(
          `${start}y - ${(+end).toFixed(2)}y : ${this.currencyFormatter(intAmt)}`,
        );
      });

      outputLines.push(
        `Total interest : ${this.currencyFormatter(finalInterest)}`,
        `${separator}`,
        `Total amount : ${this.currencyFormatter(finalInterest + principal)}`,
      );
    }

    const jsonString = `${principal}|${interest}|${startDate}|${endDate}`;
    const encoded = encodeURIComponent(btoa(jsonString));

    const serverURL = `https://clida3.web.app/calculator/${encoded}`;
    const localURL = `http://localhost:4200/calculator/${encoded}`;

    outputLines.push(`${separator}`, serverURL, '\n');
  }
}
