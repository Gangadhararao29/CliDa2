import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, IonModal } from '@ionic/angular';
import { DataBaseService } from '../../services/data-base.service';
import { CalculationService } from '../../services/calculation.service';
import { CommonService } from '../../services/common.service';

@Component({
  selector: 'app-client-data-view',
  templateUrl: './client-data-view.component.html',
  styleUrls: ['./client-data-view.component.scss'],
  standalone: false,
})
export class ClientDataViewComponent implements OnInit, OnDestroy {
  @Input() data: any;
  @Input() client: any;
  @Input() index: string | number;
  @Output() cleanUp = new EventEmitter<void>();
  @ViewChild('modal') modal?: IonModal;

  isd = Intl.NumberFormat('en-IN');
  today: string;
  private deleteTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private router: Router,
    private alertController: AlertController,
    private dataBaseService: DataBaseService,
    private calculationService: CalculationService,
    private commonService: CommonService
  ) {}

  ngOnInit() {
    this.today = this.commonService.today;
  }

  calculateDateDifference(startDate, endDate) {
    const { y, m, d } = this.calculationService.calculateTimePeriod(
      startDate,
      endDate
    );
    return `${y}y, ${m}m, ${d}d`;
  }

  totalTimeInMonths(startDate, endDate) {
    return (
      Math.round(
        this.calculationService.calculateTimePeriod(startDate, endDate).tm * 100
      ) / 100.0
    );
  }

  calculateInterest(data, endDate) {
    return this.calculationService.getTotalInterestAmount(
      {
        principal: data.principal,
        rate: data.interest,
        startDate: data.startDate,
      },
      endDate
    );
  }

  openCalculator(recordId) {
    const encoded = btoa(`${this.client.id}|${recordId}`);

    this.router.navigate(['calculator', encodeURIComponent(encoded)]);
  }

  editClientData(id) {
    this.router.navigate([
      'clients-list',
      'client-details',
      this.client.id,
      'edit-details',
      id,
    ]);
  }

  ngOnDestroy() {
    if (this.deleteTimeout !== null) {
      clearTimeout(this.deleteTimeout);
      this.deleteTimeout = null;
    }
    this.dismissModal();
  }

  dismissModal() {
    if (this.modal) {
      void this.modal.dismiss();
    }
  }

  deleteData(id) {
    const clientDataIndex = Array.isArray(this.client?.data)
      ? this.client.data.findIndex((data) => data.id == id)
      : -1;
    if (clientDataIndex === -1) {
      this.commonService.presentToast(
        'Record not found.',
        'failedToastClass',
        'alert-outline',
      );
      return;
    }
    this.presentAlertConfirm(clientDataIndex, this.client, this.client.id);
  }

  async presentAlertConfirm(clientDataIndex, clientData, key) {
    const alert = await this.alertController.create({
      header: 'Delete record?',
      message: 'This will be deleted permanently.',
      cssClass: 'alertStyle',
      backdropDismiss: false,
      animated: true,
      buttons: [
        {
          text: 'Delete',
          role: 'destructive',
          cssClass: 'bg-danger',
          handler: async () => {
            await this.commonService.presentLoading('Deleting...');
            try {
              await this.dataBaseService.deleteClientData(
                clientData,
                clientDataIndex,
                key,
              );
              this.deleteResponseHandler(clientData.data.length);
            } catch {
              this.commonService.presentToast(
                'Failed to delete record.',
                'failedToastClass',
                'alert-outline',
              );
            } finally {
              await this.commonService.dismissLoading();
            }
          },
        },
        {
          text: 'Cancel',
          role: 'cancel',
        },
      ],
    });

    await alert.present();
  }

  deleteResponseHandler(length) {
    if (length < 1) {
      this.commonService.presentToast(
        'The client has been deleted completely.\nRedirecting to the Clients List tab.',
      );
      this.router.navigate(['clients-list']);
    } else {
      this.commonService.presentToast(
        'The client record has been deleted successfully.',
      );
      this.cleanUp.emit();
    }
  }
}
