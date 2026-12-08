import { Component } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { CommonService } from '../services/common.service';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';

@Component({
  selector: 'app-operation-log',
  templateUrl: './operation-log.page.html',
  styleUrls: ['./operation-log.page.scss'],
  standalone: false,
})
export class OperationLogPage {
  logData = [];
  logDataGroup = [];
  expandedGroups = {};
  theme: string;
  constructor(
    private alertController: AlertController,
    private commonService: CommonService,
  ) { }

  ionViewWillEnter() {
    const logs = LocalStorageUtils.getItem(localStorConsts.logs);
    this.theme = this.commonService.getTheme();
    this.logData = Array.isArray(logs) ? [...logs].reverse() : [];

    const groupsMap = new Map<string, { modifiedOn: string; logs: any[] }>();
    this.logData.forEach((log) => {
      let group = groupsMap.get(log.modifiedOn);
      if (!group) {
        this.expandedGroups[log.modifiedOn] =
          this.expandedGroups[log.modifiedOn] || false;
        group = { modifiedOn: log.modifiedOn, logs: [] };
        groupsMap.set(log.modifiedOn, group);
      }
      group.logs.push(log);
    });

    this.logDataGroup = Array.from(groupsMap.values());
  }

  async showClearLogsAlert() {
    const alert = await this.alertController.create({
      header: 'Clear logs ?',
      message: 'All log entries will be cleared from this device',
      cssClass: 'alertStyle',
      backdropDismiss: false,
      animated: true,
      buttons: [
        {
          text: 'Clear',
          role: 'confirm',
          cssClass: 'bg-danger',
          handler: () => {
            this.logData = [];
            this.logDataGroup = [];
            this.expandedGroups = {};
            LocalStorageUtils.removeItem(localStorConsts.logs);
            this.commonService.presentToast('Logs cleared successfully');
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

  getStatusColor(status: string) {
    switch (status) {
      case 'new':
      case 'bulk new':
        return 'success';
      case 'delete':
      case 'bulk delete':
        return 'danger';
      case 'edit - approve':
      case 'bulk approve':
        return 'primary';
      case 'edit':
        return 'warning';
      default:
        return 'medium';
    }
  }

  toggleGroup(date) {
    this.expandedGroups[date] = !this.expandedGroups[date];
  }

  getBulkAmount(logData, operation) {
    return logData.reduce(
      (sum, rec) =>
        sum + (operation == 'bulk approve' ? rec.closedAmount : rec.principal),
      0,
    );
  }
}
