import { Component, OnDestroy, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, IonRouterOutlet, Platform } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { App } from '@capacitor/app';
import { DataBaseService } from '../services/data-base.service';
import { CommonService } from '../services/common.service';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';
import { LeasesComponent } from '../shared/leases/leases.component';

@Component({
  selector: 'app-clients-list',
  templateUrl: './clients-list.page.html',
  styleUrls: ['./clients-list.page.scss'],
  standalone: false,
})
export class ClientsListPage implements OnDestroy {
  @ViewChild('searchbar') searchbar: any | undefined;
  @ViewChild('leaseCalculator') leaseCalculator: LeasesComponent;

  clientSearchValue = '';
  isDataEmpty: boolean = true;
  debitData: Array<any> = [];
  creditData: Array<any> = [];
  leaseData: any[] = [];
  tabSection: string = 'credits';
  isSearchVisible = false;
  hideSkeletonText: boolean = false;
  theme: string = '';
  private backButtonSub: Subscription;

  constructor(
    private router: Router,
    private platform: Platform,
    private routerOutlet: IonRouterOutlet,
    private alertController: AlertController,
    private dataBaseService: DataBaseService,
    private commonService: CommonService,
  ) {}

  ionViewDidEnter() {
    this.backButtonSub?.unsubscribe();
    this.backButtonSub = this.platform.backButton.subscribeWithPriority(
      -1,
      () => {
        if (!this.routerOutlet.canGoBack()) {
          this.backButtonAction();
        }
      },
    );
  }

  ionViewWillLeave() {
    this.backButtonSub?.unsubscribe();
  }

  ngOnDestroy() {
    this.backButtonSub?.unsubscribe();
  }

  async backButtonAction() {
    const existingAlert = await this.alertController.getTop();
    const currentPath = this.router.url.split('?')[0];

    if (existingAlert) {
      await existingAlert.dismiss();
    } else if (currentPath === '/clients-list') {
      const closeAlert = await this.getCloseAlert();
      await closeAlert.present();
    } else {
      this.router.navigate(['/clients-list']);
    }
  }

  ionViewWillEnter() {
    this.hideSkeletonText = false;
    this.theme = this.commonService.getTheme();
    const savedTab = LocalStorageUtils.getStringItem(localStorConsts.tabSection);
    this.tabSection =
      savedTab === 'credits' || savedTab === 'debits' || savedTab === 'leases'
        ? savedTab
        : 'credits';
    this.getDisplayData();
  }

  getDisplayData(event?: any) {
    this.dataBaseService
      .getAllClientsDataWithKeys()
      .then((data: any[]) => {
        const list = Array.isArray(data) ? data : [];
        this.isDataEmpty = list.length == 0;
        const nextDebitData: any[] = [];
        const nextCreditData: any[] = [];

        list.forEach((client: any) => {
          const name = client?.data?.name;
          const key = client?.key;
          const records = Array.isArray(client?.data?.data)
            ? client.data.data
            : [];
          const tempDebitData: any[] = [];
          const tempCreditData: any[] = [];
          records.forEach((record: any) => {
            if (Number(record?.principal) < 0) {
              tempDebitData.push(record);
            } else {
              tempCreditData.push(record);
            }
          });
          if (tempDebitData.length) {
            nextDebitData.push({ key, data: { name, data: tempDebitData } });
          }
          if (tempCreditData.length) {
            nextCreditData.push({ key, data: { name, data: tempCreditData } });
          }
        });
        this.debitData = nextDebitData;
        this.creditData = nextCreditData;
        this.hideSkeletonText = true;

        if (event) {
          event.target?.complete();
          this.commonService.presentToast(
            'List refreshed',
            'successToastClass',
            'refresh-outline',
          );
        }
      })
      .catch(() => {
        this.hideSkeletonText = true;
        event?.target?.complete();
      });
  }

  toggleSearch() {
    this.clientSearchValue = '';
    this.isSearchVisible = !this.isSearchVisible;
    if (this.isSearchVisible) {
      this.searchbar?.setFocus();
    }
  }

  async getCloseAlert() {
    return await this.alertController.create({
      header: 'Exit app?',
      message: 'Are you sure you want to exit the app?',
      cssClass: 'alertStyle',
      backdropDismiss: false,
      animated: true,
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
        },
        {
          text: 'Exit',
          cssClass: 'bg-primary',
          handler: () => {
            App.exitApp();
          },
        },
      ],
    });
  }

  async handleRefresh(event: any) {
    if (this.tabSection == 'leases') {
      try {
        if (this.leaseCalculator) {
          await this.leaseCalculator.getLeaseClients();
        }
        this.commonService.presentToast(
          'Leases list refreshed',
          'successToastClass',
          'refresh-outline',
        );
      } catch (err) {
        console.error('Error refreshing leases:', err);
        this.commonService.presentToast(
          'Failed to refresh leases.',
          'failedToastClass',
          'alert-outline',
        );
      } finally {
        event.target?.complete();
      }
      return;
    }
    this.getDisplayData(event);
  }

  setListType(type: string) {
    switch (type) {
      case 'debits':
        this.tabSection = 'debits';
        break;
      case 'leases':
        this.tabSection = 'leases';
        break;
      case 'credits':
      default:
        this.tabSection = 'credits';
        break;
    }

    LocalStorageUtils.setStringItem(
      localStorConsts.tabSection,
      this.tabSection,
    );
  }

  initNewLease() {
    this.leaseCalculator?.initNewLease();
  }
}
