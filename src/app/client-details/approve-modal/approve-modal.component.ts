import { Component, Input, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { DataBaseService } from '../../services/data-base.service';
import { CommonService } from '../../services/common.service';
import { CalculationService } from '../../services/calculation.service';

@Component({
  selector: 'app-approve-modal',
  templateUrl: './approve-modal.component.html',
  styleUrls: ['./approve-modal.component.scss'],
  standalone: false,
})
export class ApproveModalComponent implements OnInit {
  @Input() data: any;
  @Input() client: any;

  approveDataId: any;
  hideApprovedControls = true;
  approvedAmount = 0;
  closingAmount = 0;
  isd = Intl.NumberFormat('en-IN');
  today: string;
  theme: string;

  get remainingBalance(): number {
    return this.approvedAmount - this.closingAmount;
  }

  constructor(
    private modalController: ModalController,
    private dataBaseService: DataBaseService,
    private commonService: CommonService,
    private calculationService: CalculationService,
  ) {}

  ngOnInit() {
    this.today = this.commonService.today;
    this.theme = this.commonService.getTheme();
    this.hideApprovedControls = true;
    this.approvedAmount = 0;
    this.closingAmount = 0;
  }

  async onSubmit(formRef) {
    if (!formRef.valid) return;

    const oldData = { ...this.data };
    const index = Array.isArray(this.client?.data)
      ? this.client.data.findIndex((res) => res.id === oldData.id)
      : -1;
    if (index === -1) {
      this.commonService.presentToast(
        'Record not found.',
        'failedToastClass',
        'alert-outline',
      );
      return;
    }

    const updatedClient = {
      ...this.client,
      data: this.client.data.map((r) => ({ ...r })),
    };

    if (this.hideApprovedControls || formRef.value.closeCurrentRecord) {
      updatedClient.data[index].closedOn = formRef.value.closedOn;
      updatedClient.data[index].closedAmount = +formRef.value.closedAmount;

      if (formRef.value.addNewRecord) {
        updatedClient.data.push({
          id: Date.now(),
          principal:
            Math.round(
              (this.approvedAmount - +formRef.value.closedAmount) * 100,
            ) / 100,
          interest: updatedClient.data[index].interest,
          startDate: formRef.value.closedOn,
        });
      }
    }

    if (!this.hideApprovedControls && formRef.value.updateComments) {
      const paymentDetails = `Paid ₹ ${this.isd.format(
        formRef.value.closedAmount,
      )} on ${formRef.value.closedOn.split('-').reverse().join('/')}`;
      const balanceAmount = `Balance Amt: ₹ ${this.isd.format(
        this.approvedAmount - +formRef.value.closedAmount,
      )}`;
      const newRecordAdded =
        formRef.value.addNewRecord && formRef.value.closeCurrentRecord
          ? '\nNew record added.'
          : '';

      updatedClient.data[index].comments = `${
        updatedClient.data[index].comments
          ? updatedClient.data[index].comments + '\n'
          : ''
      }${paymentDetails}\n${balanceAmount}${newRecordAdded}`;
    }

    await this.commonService.presentLoading('Closing record...');
    try {
      await this.dataBaseService.approveClientData(
        updatedClient,
        oldData,
        index,
      );
      this.client.data = updatedClient.data;
      this.modalController.dismiss();
      this.commonService.pageRefreshEmitter.next(updatedClient);
    } catch {
      this.commonService.presentToast(
        'Failed to close record.',
        'failedToastClass',
        'alert-outline',
      );
    } finally {
      await this.commonService.dismissLoading();
    }
  }

  dismissModal() {
    this.modalController.dismiss();
  }

  calculateClosedDetails(event, data, closedOn?) {
    if (event.target.name === 'closedOn') {
      const nextDate = event.target.value;
      if (!nextDate) {
        this.approvedAmount = 0;
        this.hideApprovedControls = true;
        return;
      }
      this.approvedAmount =
        Number(data.principal) + this.calculateInterest(data, nextDate);
      const diff = Math.abs(this.closingAmount - this.approvedAmount);
      this.hideApprovedControls = diff <= 1;
    }

    if (event.target.name === 'closedAmount') {
      this.closingAmount = Number(event.target.value) || 0;
      const dateVal = closedOn?.value || this.today;
      this.approvedAmount =
        Number(data.principal) + this.calculateInterest(data, dateVal);

      const diff = Math.abs(this.closingAmount - this.approvedAmount);
      this.hideApprovedControls = diff <= 1;
    }
  }

  calculateInterest(data, endDate) {
    return this.calculationService.getTotalInterestAmount(
      {
        principal: data.principal,
        rate: data.interest,
        startDate: data.startDate,
      },
      endDate,
    );
  }

  stopDefaultSubmit(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
    }
  }
}
