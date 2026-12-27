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
      const hasAnyDoc =
        (res.hasClientsDoc ?? res.clients.length > 0) ||
        (res.hasLeasesDoc ?? res.leases.length > 0);
      const hasAnyData = res.clients.length > 0 || res.leases.length > 0;
      if (isSoftRestore ? !hasAnyData : !hasAnyDoc) {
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

      const hasLeasesSection =
        clientsData?.hasLeasesDoc !== undefined
          ? Boolean(clientsData.hasLeasesDoc)
          : Array.isArray(clientsData?.leases);
      if (
        hasLeasesSection &&
        Array.isArray(clientsData?.leases) &&
        (clientsData.leases.length > 0 || replaceStatus)
      ) {
        await this.leaseService.restoreFromCloud(
          clientsData.leases,
          replaceStatus,
        );
      }

      const hasClientsSection =
        clientsData?.hasClientsDoc !== undefined
          ? Boolean(clientsData.hasClientsDoc)
          : Array.isArray(clientsData?.clients);
      if (
        hasClientsSection &&
        Array.isArray(clientsData?.clients) &&
        (clientsData.clients.length > 0 || replaceStatus)
      ) {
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
    this.firebaseService
      .generateBackupResponse()
      .then((backupData) => {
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
      })
      .catch((error) => {
        console.error('Error generating backup data:', error);
        this.commonService.presentToast(
          'Failed to export data: ' + String(error),
          'failedToastClass',
          'alert-outline',
        );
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

  async importDataAlert(
    clientsData,
    summary?: {
      validRowCount: number;
      skippedRows: Array<{ row: number; reason: string }>;
    },
  ) {
    let message =
      'You already have data. How would you like to handle it?';
    if (summary && summary.skippedRows.length > 0) {
      const preview = summary.skippedRows
        .slice(0, 3)
        .map((r) => `Row ${r.row}: ${r.reason}`)
        .join('; ');
      const suffix =
        summary.skippedRows.length > 3
          ? ` (+${summary.skippedRows.length - 3} more)`
          : '';
      message =
        `Valid rows: ${summary.validRowCount}. Skipped rows: ${summary.skippedRows.length} (${preview}${suffix}).\n` +
        'Warning: "Replace All" will remove existing local records not included in the valid rows.';
    }

    const alert = await this.alertController.create({
      header: 'Import data',
      message,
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

  private formatLocalDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  normalizeExcelDate(value: any): string | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) return null;
      const localDate = new Date(
        value.getFullYear(),
        value.getMonth(),
        value.getDate(),
        value.getHours(),
        value.getMinutes(),
        value.getSeconds(),
        value.getMilliseconds(),
      );
      // XLSX can produce a local time slightly before midnight for date-only cells.
      if (localDate.getHours() >= 12) {
        localDate.setDate(localDate.getDate() + 1);
      }
      return this.formatLocalDate(localDate);
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
      // Excel serial date epoch (1900 system): 25569 days between 1899-12-30 and 1970-01-01.
      const utcMs = Math.round(value) * 86400000 - 25569 * 86400000;
      const utcDate = new Date(utcMs);
      if (Number.isNaN(utcDate.getTime())) return null;
      const year = utcDate.getUTCFullYear();
      const month = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
      const day = String(utcDate.getUTCDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return null;
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        const [y, m, d] = trimmed.split('-').map(Number);
        const check = new Date(y, m - 1, d);
        if (
          check.getFullYear() === y &&
          check.getMonth() === m - 1 &&
          check.getDate() === d
        ) {
          return trimmed;
        }
        return null;
      }
      const parsed = new Date(trimmed);
      if (Number.isNaN(parsed.getTime())) return null;
      return this.formatLocalDate(parsed);
    }

    return null;
  }

  async excelExport(res) {
    try {
      const { utils, writeFileXLSX } = await import('xlsx');
      const fileName = `clientsData_${new Date().toJSON().slice(0, 10)}.xlsx`;
      const excelArray = [];
      (Array.isArray(res) ? res : []).forEach((client) => {
        (Array.isArray(client?.data) ? client.data : []).forEach((record) => {
          // .xlsx string cells are stored as typed strings (t: 's'), not formulas,
          // so preserve original text for faithful export/import round-trips.
          excelArray.push({
            name: client.name,
            principal: record.principal,
            interest: record.interest,
            startDate: record.startDate,
            comments: record.comments,
            closedOn: record.closedOn,
            closedAmount: record.closedAmount,
          });
        });
      });
      const ws = utils.json_to_sheet(excelArray);
      const wb = utils.book_new();
      utils.book_append_sheet(wb, ws, 'Clients Data');
      writeFileXLSX(wb, fileName);
    } catch (error) {
      console.error('Error exporting Excel file:', error);
      this.commonService.presentToast(
        'Failed to export Excel file: ' + String(error),
        'failedToastClass',
        'alert-outline',
      );
    }
  }

  parseExcelRows(data: any[]): {
    clientsData: any[];
    invalidRows: Array<{ row: number; reason: string }>;
  } {
    const clientsData = [];
    const invalidRows: Array<{ row: number; reason: string }> = [];
    let id = Date.now();

    data.forEach((record: any, idx: number) => {
      const rowNum = idx + 2; // Excel row number (1-indexed + header row)
      const rawName = record?.name;
      if (typeof rawName !== 'string' || !rawName.trim()) {
        invalidRows.push({ row: rowNum, reason: 'Missing name' });
        return;
      }

      const principal = Number(record.principal);
      if (
        record.principal === null ||
        record.principal === undefined ||
        record.principal === '' ||
        !Number.isFinite(principal) ||
        principal < 0
      ) {
        invalidRows.push({ row: rowNum, reason: 'Invalid principal' });
        return;
      }

      const interest = Number(record.interest);
      if (
        record.interest === null ||
        record.interest === undefined ||
        record.interest === '' ||
        !Number.isFinite(interest) ||
        interest < 0
      ) {
        invalidRows.push({ row: rowNum, reason: 'Invalid interest rate' });
        return;
      }

      const startDate = this.normalizeExcelDate(record.startDate);
      if (!startDate) {
        invalidRows.push({ row: rowNum, reason: 'Invalid startDate' });
        return;
      }

      let closedOn: string | null | undefined = record.closedOn;
      if (
        closedOn !== null &&
        closedOn !== undefined &&
        closedOn !== ''
      ) {
        const normalizedClosedOn = this.normalizeExcelDate(closedOn);
        if (!normalizedClosedOn) {
          invalidRows.push({ row: rowNum, reason: 'Invalid closedOn date' });
          return;
        }
        if (normalizedClosedOn < startDate) {
          invalidRows.push({
            row: rowNum,
            reason: 'closedOn is before startDate',
          });
          return;
        }
        closedOn = normalizedClosedOn;
      }

      const formattedName = this.commonService.formatToTitleCase(rawName);
      const cleanRecord: any = {
        ...record,
        id: id++,
        principal,
        interest,
        startDate,
        ...(closedOn !== undefined ? { closedOn } : {}),
      };
      delete cleanRecord.name;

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

    return { clientsData, invalidRows };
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
      const { clientsData, invalidRows } = this.parseExcelRows(data);

      await this.commonService.dismissLoading();

      if (invalidRows.length > 0) {
        const preview = invalidRows
          .slice(0, 3)
          .map((r) => `Row ${r.row}: ${r.reason}`)
          .join('; ');
        const suffix =
          invalidRows.length > 3 ? ` (+${invalidRows.length - 3} more)` : '';
        this.commonService.presentToast(
          `Skipped ${invalidRows.length} invalid row(s). ${preview}${suffix}`,
          'failedToastClass',
          'alert-outline',
        );
      }

      if (clientsData.length === 0) {
        this.inputClientData = '';
        if (invalidRows.length === 0) {
          this.commonService.presentToast(
            'No valid rows found in Excel file.',
            'failedToastClass',
            'alert-outline',
          );
        }
        return;
      }

      const validRowCount = clientsData.reduce(
        (sum, client) => sum + (client.data?.length ?? 0),
        0,
      );
      await this.importDataAlert(
        { clients: clientsData },
        { validRowCount, skippedRows: invalidRows },
      );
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
