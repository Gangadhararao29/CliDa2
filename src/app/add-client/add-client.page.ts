import { Component, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NavController } from '@ionic/angular';
import { DataBaseService } from '../services/data-base.service';
import { CommonService } from '../services/common.service';
import { PresetService } from '../services/preset.service';

@Component({
  selector: 'app-add-client',
  templateUrl: './add-client.page.html',
  styleUrls: ['./add-client.page.scss'],
  standalone: false,
})
export class AddClientPage {
  @ViewChild('formRef') formRefVariable: any;
  isAddBtnDisable: boolean;
  clientsData = [];
  today: any;
  theme: string;
  presets = [];
  private redirectTimeout: ReturnType<typeof setTimeout> | null = null;

  transactions: Array<{
    principal: number | null;
    interest: number | null;
    startDate: string;
  }> = [];

  constructor(
    private activatedRoute: ActivatedRoute,
    private dataBaseService: DataBaseService,
    private commonService: CommonService,
    private presetService: PresetService,
    private navCtrl: NavController,
  ) {}

  ionViewWillEnter() {
    this.theme = this.commonService.getTheme();
    this.presets = this.presetService.getPresets();
    this.isAddBtnDisable = false;

    this.dataBaseService
      .getAllClientsData()
      .then((res) => {
        this.clientsData = Array.isArray(res) ? res : [];
      })
      .catch(() => {
        this.clientsData = [];
      });

    this.formRefVariable?.form?.patchValue({
      userName: this.activatedRoute.snapshot.queryParamMap.get('name'),
      recordType: 'credit',
    });

    // Initialize with one transaction
    if (this.transactions.length == 0) {
      this.transactions = [
        {
          principal: null,
          interest: null,
          startDate: this.commonService.today,
        },
      ];
    }
  }

  ionViewWillLeave() {
    if (this.redirectTimeout !== null) {
      clearTimeout(this.redirectTimeout);
      this.redirectTimeout = null;
    }
  }

  getCommentHeight(event) {
    this.commonService.getCommentHeight(event);
  }

  getUserNameFeedback(userName) {
    const name: string = (userName?.control?.value ?? '').trim();

    if (name) {
      const existingClient = this.clientsData.find(
        (x) => (x?.name ?? '').trim().toLowerCase() === name.toLowerCase(),
      );
      if (existingClient) {
        return 'Client already exists. This record will be added.';
      }
    }

    return 'A new client will be created using the entered name.';
  }

  addTransaction() {
    this.transactions.push({
      principal: null,
      interest: null,
      startDate: this.commonService.today,
    });
  }

  removeTransaction(index: number) {
    if (this.transactions.length > 1) {
      this.transactions.splice(index, 1);
    }
  }

  generatePayLoad(record) {
    const sign = record.recordType === 'credit' ? 1 : -1;
    return {
      name: record.userName,
      data: this.transactions.map((t, index) => ({
        id: Date.now() + index,
        principal: sign * Math.abs(t.principal),
        interest: t.interest,
        startDate: t.startDate,
        comments: record.comments,
      })),
    };
  }

  async onSubmit(formRef) {
    if (!formRef.valid || !(formRef.value.userName ?? '').trim()) {
      this.commonService.presentToast(
        'Please fill all the fields',
        'failedToastClass',
        'alert-circle',
      );
      return;
    }
    this.isAddBtnDisable = true;
    await this.commonService.presentLoading('Adding record...');
    try {
      const payload = this.generatePayLoad(formRef.value);
      await this.dataBaseService.createDataRecords(payload);
      await this.routeToClientList(formRef);
    } catch {
      this.isAddBtnDisable = false;
      await this.commonService.dismissLoading();
      this.commonService.presentToast(
        'Failed to add record.',
        'failedToastClass',
        'alert-circle',
      );
    }
  }

  async routeToClientList(formRef) {
    const keepOpen = Boolean(formRef.value.multiRecordsSelected);
    const message = keepOpen
      ? 'These records have been added successfully.'
      : 'These records have been added successfully.\nRedirecting to the previous tab.';

    await this.commonService.dismissLoading();
    if (this.redirectTimeout !== null) {
      clearTimeout(this.redirectTimeout);
    }
    this.redirectTimeout = setTimeout(() => {
      this.redirectTimeout = null;
      this.isAddBtnDisable = false;
      this.commonService.presentToast(message);
      if (!keepOpen) {
        this.navCtrl.back();
        formRef.resetForm();
        this.transactions = [
          {
            principal: null,
            interest: null,
            startDate: this.commonService.today,
          },
        ];
      } else {
        this.dataBaseService
          .getAllClientsData()
          .then((res) => {
            this.clientsData = Array.isArray(res) ? res : [];
          })
          .catch(() => {});
      }
    }, 300);
  }

  changeRadio(event) {
    this.formRefVariable.form.controls.recordType.setValue(event);
  }

  formatPresetLabel(preset: any): string {
    return this.presetService.formatPresetLabel(preset);
  }

  applyPreset(preset: any) {
    const transLen = this.transactions.length;
    if (transLen > 0) {
      this.transactions[transLen - 1].principal = preset.principal;
      this.transactions[transLen - 1].interest = preset.interest;
    }
    this.commonService.presentToast(
      'Preset applied to last transaction',
      'successToastClass',
      'checkmark-circle',
    );
  }

  saveCurrentAsPreset() {
    const transLen = this.transactions.length;
    if (transLen > 0) {
      const principal = this.transactions[transLen - 1].principal;
      const interest = this.transactions[transLen - 1].interest;

      if (principal !== null && principal !== undefined && interest !== null && interest !== undefined && interest >= 0) {
        const added = this.presetService.addPreset({ principal, interest });
        this.presets = this.presetService.getPresets();
        this.commonService.presentToast(
          added ? 'Preset saved' : 'Preset already exists',
          added ? 'successToastClass' : 'warningToastClass',
          'bookmark',
        );
      } else {
        this.commonService.presentToast(
          `Enter principal and interest in Transaction ${transLen}`,
          'failedToastClass',
          'alert-circle',
        );
      }
    }
  }

  removeFirstPreset() {
    this.presetService.removePreset(0);
    const message =
      this.presets.length == 1
        ? 'Presets have been reset'
        : 'First preset has been removed';

    this.presets = this.presetService.getPresets();
    this.commonService.presentToast(message, 'successToastClass', 'bookmark');
  }
}
