import { Component, OnDestroy, ViewChild } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { CommonService } from '../services/common.service';
import { DataBaseService } from '../services/data-base.service';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';
import { LeaseService } from '../services/lease.service';
import { getDeviceInfo } from '../shared/device-info.util';
import { DeviceInfo } from '../models/device-info.model';

@Component({
  selector: 'app-about',
  templateUrl: './about.page.html',
  styleUrls: ['./about.page.scss'],
  standalone: false,
})
export class AboutPage implements OnDestroy {
  @ViewChild('modal1') modal1: any;
  @ViewChild('select2') select2;

  themeName = LocalStorageUtils.getStringItem(localStorConsts.theme);
  isModalOpen = false;
  latestVersion = '0.0.0';
  currentVersion = '3.26.06';
  gitHubResponse = [];
  loadingData = true;
  theme: string;
  isWebVersion: boolean = false;
  isUpdateAvailable = false;
  deviceInfo?: DeviceInfo;
  private releaseSub?: Subscription;

  constructor(
    public alertController: AlertController,
    private httpClient: HttpClient,
    private commonService: CommonService,
    private dataBaseService: DataBaseService,
    private leaseService: LeaseService,
  ) {}

  ionViewWillEnter() {
    this.isWebVersion = Capacitor.getPlatform() === 'web';
    this.theme = this.commonService.getTheme();
    this.loadingData = false;
    this.deviceInfo = getDeviceInfo();
    App.getInfo()
      .then((suc) => {
        if (suc?.version) this.currentVersion = suc.version;
      })
      .catch(() => {});
  }

  ionViewWillLeave() {
    this.releaseSub?.unsubscribe();
    this.isModalOpen = false;
    this.modal1?.dismiss();
  }

  ngOnDestroy() {
    this.releaseSub?.unsubscribe();
  }

  checkForUpdate() {
    this.isModalOpen = false;
    App.getInfo()
      .then((suc) => {
        if (suc?.version) this.currentVersion = suc.version;
      })
      .catch(() => {});
    this.releaseSub?.unsubscribe();
    this.releaseSub = this.httpClient
      .get('https://api.github.com/repos/gangadhararao29/clida2/releases')
      .subscribe({
        next: (res: Array<any>) => {
          this.gitHubResponse = Array.isArray(res) ? res : [];
          if (this.gitHubResponse[0]?.tag_name) {
            this.latestVersion = this.gitHubResponse[0].tag_name.slice(1);
          }
          this.isModalOpen = true;
        },
        error: () => {
          this.commonService.presentToast(
            'Unable to fetch release notes right now.',
            'failedToastClass',
            'alert-outline',
          );
        },
      });
  }

  private updateUpdateAvailability() {
    const lv = this.latestVersion.split('.').map(Number);
    const cv = this.currentVersion.split('.').map(Number);

    const isFirstUpdate = lv[0] >= cv[0];
    const isSecondUpdate = lv[1] >= cv[1];
    const isThirdUpdate = lv[2] > cv[2];

    this.isUpdateAvailable = isFirstUpdate && isSecondUpdate && isThirdUpdate;
  }

  setOpen(isOpen: boolean) {
    this.isModalOpen = isOpen;
  }

  async presentDeleteAlert() {
    const alert = await this.alertController.create({
      header: 'Reset app data?',
      message: 'This will remove all saved data and restore default settings.',
      backdropDismiss: false,
      animated: true,
      cssClass: 'alertStyle',
      buttons: [
        {
          text: 'Reset',
          role: 'submit',
          cssClass: 'bg-danger',
          handler: () => {
            this.resetData();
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

  async resetData() {
    const [clientsResult, leasesResult] = await Promise.allSettled([
      this.dataBaseService.deleteDataBase(),
      this.leaseService.deleteDataBase(),
    ]);

    const failedTargets: string[] = [];
    if (clientsResult.status === 'rejected') failedTargets.push('clients');
    if (leasesResult.status === 'rejected') failedTargets.push('leases');

    if (failedTargets.length > 0) {
      const message =
        failedTargets.length === 2
          ? 'Failed to reset app data.'
          : `Partial reset failure: unable to clear ${failedTargets[0]} database.`;
      this.commonService.presentToast(
        message,
        'failedToastClass',
        'alert-outline',
      );
      return;
    }

    Object.values(localStorConsts).forEach((key) =>
      LocalStorageUtils.removeItem(key),
    );
    this.changeTheme({ detail: { value: 'auto' } });
    if (this.select2) {
      this.select2.value = 'auto';
    }
    this.commonService.presentToast(
      'The factory reset has been completed successfully.',
    );
  }

  handleThemeBtnClick() {
    this.select2?.el?.click();
  }

  changeTheme(event) {
    const selectedTheme = event.detail.value;
    LocalStorageUtils.setStringItem(localStorConsts.theme, selectedTheme);
    this.themeName = selectedTheme;
    this.theme = this.commonService.applyTheme(selectedTheme);
    this.commonService.pageRefreshEmitter.next({ type: 'theme-change' });
  }

  async changeSort(event) {
    if (!event?.target?.value) return;

    await this.commonService.presentLoading('Sorting data...');
    event.target.disabled = true;
    try {
      const clients = await this.dataBaseService.getAllClientsData();
      clients.forEach((ele) => {
        if (!Array.isArray(ele?.data)) return;
        ele.data.sort((a, b) => {
          let keyA = new Date(a.startDate);
          let keyB = new Date(b.startDate);
          if (!(a.closedOn && b.closedOn)) {
            if (a.closedOn) keyA = new Date();
            if (b.closedOn) keyB = new Date();
          }
          return keyA.getTime() - keyB.getTime();
        });
      });

      if (event.target.value === 'name') {
        clients.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      } else if (event.target.value === 'year') {
        clients.sort((a, b) => {
          const aFirst = a.data?.[0];
          const bFirst = b.data?.[0];
          if (!aFirst || !bFirst) return 0;
          let keyA = new Date(aFirst.startDate);
          let keyB = new Date(bFirst.startDate);
          if (!(aFirst.closedOn && bFirst.closedOn)) {
            if (aFirst.closedOn) keyA = new Date();
            if (bFirst.closedOn) keyB = new Date();
          }
          return keyA.getTime() - keyB.getTime();
        });
      }

      await this.dataBaseService.saveBulkClients(clients, true);
      this.commonService.presentToast('The data has been sorted successfully.');
    } catch {
      this.commonService.presentToast(
        'Failed to sort data.',
        'failedToastClass',
        'alert-outline',
      );
    } finally {
      await this.commonService.dismissLoading();
      event.target.disabled = false;
      event.target.value = null;
    }
  }

  async cleanData() {
    await this.commonService.presentLoading('Cleaning data...', 1000);
    try {
      await Promise.all([
        this.leaseService.cleanLeaseClients(),
        this.dataBaseService.cleanClientsData(),
      ]);
      this.commonService.presentToast(
        'All empty data and errors have been fixed.',
      );
    } catch (err) {
      console.error('Error cleaning data:', err);
      this.commonService.presentToast(
        'Failed to clean data.',
        'failedToastClass',
        'alert-outline',
      );
    } finally {
      await this.commonService.dismissLoading();
    }
  }

  async cleanApproveData() {
    await this.commonService.presentLoading('Removing closed records...', 1000);
    try {
      await this.dataBaseService.cleanApprovedData();
      this.commonService.presentToast('All approved data has been removed.');
    } catch (err) {
      console.error('Error removing closed records:', err);
      this.commonService.presentToast(
        'Failed to remove approved data.',
        'failedToastClass',
        'alert-outline',
      );
    } finally {
      await this.commonService.dismissLoading();
    }
  }

  getDateString(dateString) {
    return new Date(dateString).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  formatReleaseNotes(markdown: string): string {
    if (!markdown) {
      return '';
    }

    const escaped = markdown
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const formatInline = (text: string) =>
      text
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(
          /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
          '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
        );

    const lines = escaped.replace(/\r\n/g, '\n').split('\n');
    const html: string[] = [];
    let inList = false;

    const closeList = () => {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        continue;
      }

      const headingMatch = line.match(/^#{1,6}\s+(.*)$/);
      if (headingMatch) {
        closeList();
        html.push(`<div class="fw-bold mt-2 mb-1">${formatInline(headingMatch[1])}</div>`);
        continue;
      }

      const listMatch = line.match(/^[-*]\s+(.*)$/);
      if (listMatch) {
        if (!inList) {
          html.push('<ul class="mb-1 ps-3">');
          inList = true;
        }
        html.push(`<li>${formatInline(listMatch[1])}</li>`);
        continue;
      }

      closeList();
      html.push(`<div class="mb-1">${formatInline(line)}</div>`);
    }

    closeList();
    return html.join('');
  }
}
