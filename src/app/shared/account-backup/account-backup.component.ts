import { Component, OnDestroy, OnInit, Input } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { FirebaseService } from '../../services/firebase.service';
import { AutoBackupSettings } from '../../models/firebase.model';
import { CommonService } from '../../services/common.service';
import { DataBaseService } from '../../services/data-base.service';
import { LeaseService } from '../../services/lease.service';
import { localStorConsts, LocalStorageUtils } from '../local-storage';

@Component({
  selector: 'app-account-backup',
  templateUrl: './account-backup.component.html',
  styleUrls: ['./account-backup.component.scss'],
  standalone: false,
})
export class AccountBackupComponent implements OnInit, OnDestroy {
  @Input() theme: string;
  @Input() hideHelp: boolean = false;

  loadingData = true;
  user: any = null;
  isWebVersion: boolean = false;
  autoBackupEnabled: boolean = false;
  backupInterval: string = '1';
  cloudSyncType: string = 'soft';
  fileType = 'json';
  inputClientData: any;
  isHelpPopoverOpen = false;
  popoverEvent: any = null;
  private authUnsubscribe: (() => void) | null = null;

  constructor(
    public alertController: AlertController,
    private router: Router,
    private firebaseService: FirebaseService,
    private commonService: CommonService,
    private dataBaseService: DataBaseService,
    private leaseService: LeaseService,
  ) {}

  ngOnInit() {
    this.isWebVersion = Capacitor.getPlatform() === 'web';
    if (this.isWebVersion) {
      this.authUnsubscribe = this.firebaseService.onAuthStateChanged((user) => {
        this.user = user ?? null;
        this.loadingData = false;
      });
    } else {
      this.loadingData = false;
    }

    // Load auto-backup settings
    const backupSettings = this.firebaseService.getAutoBackupSettings();
    this.autoBackupEnabled = backupSettings.enabled;
    this.backupInterval = `${backupSettings.interval}`;
  }

  ngOnDestroy() {
    this.authUnsubscribe?.();
    this.authUnsubscribe = null;
  }

  async signInWithGoogle() {
    try {
      this.user = await this.firebaseService.signInWithGoogle();
      this.commonService.presentToast('You have signed in successfully.');
    } catch (err: any) {
      this.commonService.presentToast(
        err.message,
        'failedToastClass',
        'alert-outline',
      );
    }
  }

  async logOutUser() {
    try {
      await this.firebaseService.signOutUser();
      this.user = null;
      this.commonService.presentToast('You have signed out successfully.');
    } catch (error) {
      this.commonService.presentToast(
        'Error signing out: ' + String(error),
        'failedToastClass',
        'alert-outline',
      );
    }
  }

  async loadCloudData(isSoftRestore = false) {
    try {
      const uid = this.user?.uid;
      if (!uid) return;
      const res = await this.firebaseService.loadCloudData(uid);
      const hasClients = res.clients.length > 0 || res.leases.length > 0;
      if (!hasClients) {
        this.commonService.presentToast('No data was found.');
      } else {
        await this.importHandler(res, !isSoftRestore);
      }
    } catch (error) {
      console.error('Error loading cloud data:', error);
      this.commonService.presentToast(
        'Error loading cloud data: ' + String(error),
        'failedToastClass',
        'alert-outline',
      );
    }
  }

  async uploadToCloud(isSoftBackup = false) {
    try {
      const uid = this.user?.uid;
      if (!uid) return;
      await this.commonService.presentLoading('Uploading ...');
      const payload = await this.firebaseService.getModifiedData(
        isSoftBackup,
        uid,
      );

      await this.commonService.dismissLoading();

      await this.uploadDataAlert(payload, uid);
    } catch (error) {
      console.error('Error uploading data to cloud:', error);
      await this.commonService.dismissLoading();
      this.commonService.presentToast(
        'Error uploading data to cloud: ' + String(error),
        'failedToastClass',
        'alert-outline',
      );
    }
  }

  async uploadDataAlert(payload: any, uid: string) {
    const message = `${payload.updatedClients.length} clients updated\n${payload.clients.length - payload.updatedClients.length} clients unmodified\n${payload.removedClients.length} clients removed`;

    const alert = await this.alertController.create({
      header: 'Please confirm to backup your existing data?',
      cssClass: 'alertStyle',
      backdropDismiss: false,
      animated: true,
      message,
      buttons: [
        {
          text: 'Confirm',
          cssClass: 'bg-primary',
          handler: async () => await this.uploadDataHandler(payload, uid),
        },
        {
          text: 'Cancel',
          role: 'cancel',
          handler: () => {},
        },
      ],
    });

    await alert.present();
  }

  async uploadDataHandler(payload: any, uid: string) {
    await this.commonService.presentLoading('Uploading data to cloud...');
    try {
      await this.firebaseService.uploadToCloud(uid, payload);
      LocalStorageUtils.setStringItem(
        localStorConsts.lastCloudSync,
        new Date().toISOString(),
      );
      await this.commonService.presentToast('The upload was successful.');
    } catch (error) {
      console.error('Error uploading data to cloud:', error);
      this.commonService.presentToast(
        'Error uploading data to cloud: ' + String(error),
        'failedToastClass',
        'alert-outline',
      );
    } finally {
      await this.commonService.dismissLoading();
    }
  }

  async importHandler(clientsData, replaceStatus) {
    await this.commonService.presentLoading('Importing data...');
    try {
      if (clientsData?.userPreferences) {
        this.commonService.setUserPreferences(clientsData);
      }

      if (Array.isArray(clientsData?.leases) && (clientsData.leases.length > 0 || replaceStatus)) {
        await this.leaseService.restoreFromCloud(
          clientsData.leases,
          replaceStatus,
        );
      }

      if (Array.isArray(clientsData?.clients) && (clientsData.clients.length > 0 || replaceStatus)) {
        await this.dataBaseService.saveBulkClients(
          clientsData.clients,
          replaceStatus,
        );
      }

      this.inputClientData = '';
      this.commonService.presentToast(
        'Data imported successfully.\nRedirecting to the Clients List tab.',
      );
      this.router.navigate(['clients-list']);
    } catch (error) {
      console.error('Error importing data:', error);
      this.commonService.presentToast(
        'Failed to import data: ' + String(error),
        'failedToastClass',
        'alert-outline',
      );
    } finally {
      await this.commonService.dismissLoading();
    }
  }

  exportData() {
    this.firebaseService.generateBackupResponse().then((backupData) => {
      if (this.fileType === 'json') {
        const clientDataString = JSON.stringify(backupData);
        if (this.isWebVersion) {
          this.nativeSaveByUrl(clientDataString);
        } else {
          this.writeSecretFile(clientDataString);
        }
      } else {
        void this.excelExport(backupData.clients);
      }
    });
  }

  nativeSaveByUrl(clientsDataString: string) {
    const a = document.createElement('a');
    const file = new Blob([clientsDataString], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    a.href = url;
    a.download = `clientsData_${new Date().toJSON().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async writeSecretFile(clientsDataString: string) {
    const fileName = `CliDa/clientsData_${new Date()
      .toJSON()
      .slice(0, 10)}.json`;
    await Filesystem.writeFile({
      path: fileName,
      data: clientsDataString,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    })
      .then(() => {
        this.commonService.presentToast(
          `The file has been saved successfully in Documents/${fileName}.`,
        );
      })
      .catch((err) => {
        this.commonService.presentToast(
          'Failed to save file: ' + String(err),
          'failedToastClass',
          'alert-outline',
        );
      });
  }

  importData(target) {
    const file = target?.files?.item?.(0) || target?.files?.[0];
    if (!file) return;

    if (this.fileType === 'excel') {
      this.excelImport(target);
    } else {
      const fileReader = new FileReader();
      fileReader.readAsText(file);
      fileReader.onload = () => {
        try {
          this.importDataAlert(JSON.parse(fileReader.result.toString()));
        } catch (err) {
          this.commonService.presentToast(
            err,
            'failedToastClass',
            'alert-outline',
          );
          this.inputClientData = '';
        }
      };
    }
  }

  async importDataAlert(clientsData) {
    const alert = await this.alertController.create({
      header: 'Import data',
      message: 'You already have data. How would you like to handle it?',
      cssClass: 'alertMultiStyle',
      backdropDismiss: false,
      animated: true,
      buttons: [
        {
          text: 'Sync with local',
          cssClass: 'bg-primary',
          handler: () => {
            this.importHandler(clientsData, false);
          },
        },
        {
          text: 'Replace All',
          cssClass: 'bg-primary',
          handler: () => {
            this.importHandler(clientsData, true);
          },
        },
        {
          text: 'Cancel',
          role: 'cancel',
          handler: () => {
            this.inputClientData = '';
          },
        },
      ],
    });
    await alert.present();
  }

  private sanitizeExcelCell(value: any): any {
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) {
      return `'${value}`;
    }
    return value;
  }

  async excelExport(res) {
    const { utils, writeFileXLSX } = await import('xlsx');
    const fileName = `clientsData_${new Date().toJSON().slice(0, 10)}.xlsx`;
    const excelArray = [];
    (Array.isArray(res) ? res : []).forEach((client) => {
      (Array.isArray(client?.data) ? client.data : []).forEach((record) => {
        excelArray.push({
          name: this.sanitizeExcelCell(client.name),
          principal: record.principal,
          interest: record.interest,
          startDate: record.startDate,
          comments: this.sanitizeExcelCell(record.comments),
          closedOn: record.closedOn,
          closedAmount: record.closedAmount,
        });
      });
    });
    const ws = utils.json_to_sheet(excelArray);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, 'Clients Data');
    writeFileXLSX(wb, fileName);
  }

  async excelImport(target) {
    const file = target?.files?.[0];
    if (!file) return;

    try {
      await this.commonService.presentLoading('Reading Excel file...');
      const { read, utils } = await import('xlsx');
      const wb = read(await file.arrayBuffer(), { cellDates: true });
      const firstSheetName = wb.SheetNames?.[0];
      if (!firstSheetName) {
        throw new Error('The Excel file does not contain any sheets.');
      }
      const data = utils.sheet_to_json(wb.Sheets[firstSheetName]);
      const clientsData = [];
      let id = Date.now();
      data.forEach((record: any) => {
        if (!record?.name) return;
        const formattedName = this.commonService.formatToTitleCase(
          String(record.name),
        );
        const cleanRecord: any = { ...record, id: id++ };
        delete cleanRecord.name;
        if (cleanRecord.startDate instanceof Date) {
          cleanRecord.startDate = cleanRecord.startDate.toISOString().slice(0, 10);
        }
        if (cleanRecord.closedOn instanceof Date) {
          cleanRecord.closedOn = cleanRecord.closedOn.toISOString().slice(0, 10);
        }

        const clientIndex = clientsData.findIndex(
          (client) => client.name === formattedName,
        );
        if (clientIndex > -1) {
          clientsData[clientIndex].data.push(cleanRecord);
        } else {
          clientsData.push({
            name: formattedName,
            data: [cleanRecord],
            lastModifiedOn: Date.now(),
          });
        }
      });

      await this.commonService.dismissLoading();
      await this.importDataAlert({ clients: clientsData });
    } catch (err) {
      await this.commonService.dismissLoading();
      this.inputClientData = '';
      this.commonService.presentToast(
        'Failed to import Excel file: ' + String(err),
        'failedToastClass',
        'alert-outline',
      );
    }
  }

  get lastCloudSync(): string | null {
    return LocalStorageUtils.getStringItem(localStorConsts.lastCloudSync);
  }

  get lastDataModified(): string | null {
    return LocalStorageUtils.getStringItem(localStorConsts.lastDataModified);
  }

  get isBackupNeeded(): boolean {
    const sync = this.lastCloudSync;
    const modified = this.lastDataModified;
    if (!sync) return true;
    if (!modified) return false;
    return new Date(modified) > new Date(sync);
  }

  get lastBackupDate(): string | null {
    return this.firebaseService.getLastBackupDate();
  }

  get nextBackupDate(): Date | null {
    return this.firebaseService.getNextBackupDate();
  }

  onAutoBackupToggle() {
    this.saveAutoBackupSettings();
  }

  onBackupIntervalChange() {
    this.saveAutoBackupSettings();
  }

  private saveAutoBackupSettings() {
    const settings: AutoBackupSettings = {
      enabled: this.autoBackupEnabled,
      interval: +this.backupInterval,
    };
    this.firebaseService.saveAutoBackupSettings(settings);
    this.firebaseService.initializeAutoBackup();
  }
}
