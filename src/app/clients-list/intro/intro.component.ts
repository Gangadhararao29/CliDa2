import {
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ViewChild,
} from '@angular/core';
import { DataBaseService } from '../../services/data-base.service';
import { LeaseService } from '../../services/lease.service';
import { LocalStorageUtils, localStorConsts } from '../../shared/local-storage';
import { AlertController } from '@ionic/angular';
import { CommonService } from '../../services/common.service';

@Component({
  selector: 'app-intro',
  templateUrl: './intro.component.html',
  styleUrls: ['./intro.component.scss'],
  standalone: false,
})
export class IntroComponent implements OnDestroy {
  @ViewChild('creditDebitList') creditDebitList;
  @Output() reloadClientList = new EventEmitter();
  @Input() theme: string;
  private scrollTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private alertController: AlertController,
    private dataBaseService: DataBaseService,
    private leaseService: LeaseService,
    private commonService: CommonService,
  ) {}

  ngOnDestroy() {
    if (this.scrollTimeout !== null) {
      clearTimeout(this.scrollTimeout);
      this.scrollTimeout = null;
    }
  }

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
    try {
      const response = await fetch('assets/clientsData.json');
      if (!response.ok) {
        throw new Error(`Failed to fetch demo data (${response.status})`);
      }
      const data = await response.json();
      await this.dataBaseService.loadSampleData(data.clients);
      await this.leaseService.restoreFromCloud(data.leases);
      LocalStorageUtils.setItem(localStorConsts.logs, data.logs || []);
      this.reloadClientList.emit(true);
      this.scrollTimeout = setTimeout(() => {
        this.creditDebitList?.nativeElement?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      });
      this.commonService.presentToast('Sample data loaded successfully');
    } catch {
      this.commonService.presentToast(
        'Failed to load sample data.',
        'failedToastClass',
        'alert-outline',
      );
    }
  }
}
