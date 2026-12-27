import { Component, OnInit, ViewChild } from '@angular/core';
import { DataBaseService } from '../services/data-base.service';
import { CommonService } from '../services/common.service';
import { CalculationService } from '../services/calculation.service';
import { LocalStorageUtils, localStorConsts } from '../shared/local-storage';

@Component({
  selector: 'app-adv-search',
  templateUrl: './adv-search.page.html',
  styleUrls: ['./adv-search.page.scss'],
  standalone: false,
})
export class AdvSearchPage implements OnInit {
  @ViewChild('modal') modal: any;
  sortAndFilterParams = [];
  displayData = [];
  showSortMissingText = false;
  showFilterMissingText = false;
  showFilterRangeErrorText = true;
  showNoRecords = false;
  clientSearchValue = '';
  hideSkeletonText = true;
  theme: string;

  constructor(
    private dataBaseService: DataBaseService,
    private commonService: CommonService,
    private calculationService: CalculationService
  ) {}

  ngOnInit() {
    const storedValue = LocalStorageUtils.getItem(localStorConsts.sortAndFilterParams);
    this.sortAndFilterParams = Array.isArray(storedValue) ? storedValue : [];
  }

  ionViewWillEnter() {
    this.theme = this.commonService.getTheme();
    this.resetDisplayData();
  }

  resetDisplayData() {
    this.dataBaseService
      .getAllClientsDataWithKeys()
      .then((res) => {
        this.displayData = Array.isArray(res) ? res : [];
        this.showNoRecords = this.displayData.length === 0;
        this.hideSkeletonText = true;
      })
      .catch(() => {
        this.displayData = [];
        this.showNoRecords = true;
        this.hideSkeletonText = true;
      });
  }

  addNewParams(formRef) {
    if (this.checkFormValidation(formRef.value)) {
      this.removeAllErrors();
      this.sortAndFilterParams.unshift({
        active: 'light',
        sort: {
          by: formRef.value.sortBy,
          order: formRef.value.sortOrder,
        },
        filter: {
          by: formRef.value.filterBy,
          min: formRef.value.filterMin,
          max: formRef.value.filterMax,
        },
      });
      this.postAdditionNewParams();
    }
  }

  checkFormValidation(formValue): boolean {
    this.removeAllErrors();
    if (formValue.sortBy || formValue.filterBy) {
      if (formValue.filterBy) {
        const min = Number(formValue.filterMin) || 0;
        const max = Number(formValue.filterMax) || 0;
        const validRange =
          min >= 0 && max >= 0 && (min > 0 || max > 0) && (max === 0 || min <= max);
        this.showFilterRangeErrorText = validRange;
        return validRange;
      }
      return true;
    } else {
      this.showFilterMissingText = true;
      this.showSortMissingText = true;
      return false;
    }
  }

  removeAllErrors() {
    this.showSortMissingText = false;
    this.showFilterMissingText = false;
    this.showFilterRangeErrorText = true;
  }

  postAdditionNewParams() {
    this.modal.dismiss();
    this.commonService.presentToast('A new model has been added successfully.');
    this.sortAndFilterParams.forEach((ele) => (ele.active = 'light'));
    LocalStorageUtils.setItem(
      localStorConsts.sortAndFilterParams,
      this.sortAndFilterParams
    );
    this.applyParams(0);
  }

  applyParams(index) {
    this.hideSkeletonText = false;
    const paramsModel = this.sortAndFilterParams[index];
    if (paramsModel.active === 'light') {
      this.sortAndFilterParams.forEach((ele) => {
        ele.active = 'light';
      });
      paramsModel.active = 'primary';
    } else {
      paramsModel.active = 'light';
      this.hideSkeletonText = true;
      this.resetDisplayData();
      return;
    }

    this.dataBaseService
      .getAllClientsDataWithKeys()
      .then((res) => {
        this.displayData = Array.isArray(res) ? res : [];
        if (paramsModel.filter.by) {
          this.filterDataModel(paramsModel);
        }
        if (paramsModel.sort.by) {
          this.sortDataModel(paramsModel);
        }
        this.hideSkeletonText = true;
        this.showNoRecords = this.displayData.length === 0;
      })
      .catch(() => {
        this.hideSkeletonText = true;
      });
  }

  filterDataModel(paramsModel) {
    const min = Number(paramsModel.filter.min) || 0;
    const max = Number(paramsModel.filter.max) || 0;
    const hasMax = max > 0;
    const isPrincipalFilter = paramsModel.filter.by === 'principal';

    this.displayData = this.displayData.filter((ele) => {
      const records = Array.isArray(ele?.data?.data) ? ele.data.data : [];
      ele.data.data = records.filter((rec) => {
        if (isPrincipalFilter) {
          const absPrincipal = Math.abs(Number(rec.principal) || 0);
          return absPrincipal >= min && (!hasMax || absPrincipal <= max);
        }
        const timePeriod =
          this.calculationService.calculateTimePeriod(rec.startDate).tm / 12.0;
        return timePeriod >= min && (!hasMax || timePeriod <= max);
      });
      return ele.data.data.length > 0;
    });
  }

  sortDataModel(paramsModel) {
    if (paramsModel.sort.by === 'time') {
      this.displayData.forEach((ele) => {
        ele.data.data.sort((a, b) => {
          const keyA = new Date(a.startDate).getTime();
          const keyB = new Date(b.startDate).getTime();
          if (Number.isNaN(keyA) || Number.isNaN(keyB)) return 0;
          return (paramsModel.sort.order === 'asc' ? -1 : 1) * (keyA - keyB);
        });
      });

      this.displayData.sort((a, b) => {
        const aStart = a.data?.data?.[0]?.startDate;
        const bStart = b.data?.data?.[0]?.startDate;
        if (!aStart || !bStart) return 0;
        const keyA = new Date(aStart).getTime();
        const keyB = new Date(bStart).getTime();
        if (Number.isNaN(keyA) || Number.isNaN(keyB)) return 0;
        return (paramsModel.sort.order === 'asc' ? -1 : 1) * (keyA - keyB);
      });
    }

    if (paramsModel.sort.by === 'name') {
      this.displayData.sort(
        (a, b) =>
          (paramsModel.sort.order === 'des' ? -1 : 1) *
          (a.data?.name ?? '').localeCompare(b.data?.name ?? '')
      );
    }
  }

  deleteActiveParam() {
    const paramIndex = this.sortAndFilterParams.findIndex(
      (ele) => ele.active === 'primary'
    );
    if (paramIndex > -1) {
      this.sortAndFilterParams.splice(paramIndex, 1);
      this.resetDisplayData();
      LocalStorageUtils.setItem(
        localStorConsts.sortAndFilterParams,
        this.sortAndFilterParams
      );
      this.commonService.presentToast(
        'The parameters have been deleted successfully.'
      );
    } else {
      this.commonService.presentToast(
        'Please select a parameter to delete.',
        'failedToastClass',
        'alert-outline'
      );
    }
  }

  ionViewWillLeave() {
    if (this.modal) this.modal.dismiss();
  }

  formatAmount(amount) {
    if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
      return '';
    }
    const num = Number(amount);
    const amountInThousands = Math.abs(num / 1000);
    return amountInThousands >= 1
      ? `${Math.round((num / 1000) * 100) / 100}K`
      : num;
  }
}
