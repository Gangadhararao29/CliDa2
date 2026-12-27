import {
  Component,
  EventEmitter,
  Input,
  Output,
  ViewChild,
} from '@angular/core';
import * as sampleData from '../../../assets/clientsData.json';
import { DataBaseService } from '../../services/data-base.service';
import { LeaseService } from '../../services/lease.service';
import { LocalStorageUtils, localStorConsts } from '../../shared/local-storage';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { CommonService } from '../../services/common.service';

@Component({
  selector: 'app-intro',
  templateUrl: './intro.component.html',
  styleUrls: ['./intro.component.scss'],
  standalone: false,
})
export class IntroComponent {
  @ViewChild('creditDebitList') creditDebitList;
  @Output() reloadClientList = new EventEmitter();
  @Input() theme: string;

  constructor(
    private alertController: AlertController,
    private dataBaseService: DataBaseService,
    private leaseService: LeaseService,
    private commonService: CommonService,
    private router: Router,
  ) {}

  async loadSampleData() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    const alert = await this.alertController.create({
      header: 'Load demo data?',
      message:
        'Demo data will be loaded so you can explore the app. You can delete it anytime in Info > Factory reset app.',
      cssClass: 'alertStyle',
      backdropDismiss: false,
      animated: true,
      buttons: [
        {
          text: 'Load',
          cssClass: 'bg-success',
          handler: () => {
            this.confirmLoadSampleData();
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

  private async confirmLoadSampleData() {
    const data = sampleData['default'];
    await this.dataBaseService.loadSampleData(data.clients);
    await this.leaseService.restoreFromCloud(data.leases);
    LocalStorageUtils.setItem(localStorConsts.logs, data.logs || []);
    this.reloadClientList.emit(true);
    setTimeout(() => {
      this.creditDebitList.nativeElement.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      // this.router.navigate(['/clients-list']);
    });
    this.commonService.presentToast('Sample Data loaded Successfully');
  }
}
