import { Component, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonService } from '../services/common.service';
import { DataBaseService } from '../services/data-base.service';
import { CalculationService } from '../services/calculation.service';
import { ShareContentService } from '../services/share-content.service';
import { NgForm } from '@angular/forms';
import { LocalStorageUtils, localStorConsts } from '../shared/local-storage';

@Component({
  selector: 'app-calculator',
  templateUrl: './calculator.page.html',
  styleUrls: ['./calculator.page.scss'],
  standalone: false,
})
export class CalculatorPage {
  @ViewChild('calcHistory') calcsHistoryComp;
  @ViewChild('formRef') form: NgForm;
  linkData = {
    timePeriod: { d: null, m: null, y: null },
  } as any;
  timePeriodObject = { d: null, m: null, y: null, tm: null };
  interestObj = {} as any;
  advIntShow = false;
  showCalculatedData = false;
  intArray = [];
  finalInterest = 0;
  theme: string;
  calcsHistory = [];
  presentObj = { data: [] } as any;
  private autoSubmitTimeout: ReturnType<typeof setTimeout> | null = null;
  private resetTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private activatedRoute: ActivatedRoute,
    private dataBaseService: DataBaseService,
    private commonService: CommonService,
    private calculationService: CalculationService,
    private shareContentService: ShareContentService,
    private router: Router,
  ) {}

  ionViewWillEnter() {
    this.theme = this.commonService.getTheme();
    this.calcsHistory = LocalStorageUtils.getItem(localStorConsts.calcsHistory) || [];

    const encoded = this.activatedRoute.snapshot.params.encoded;
    let params;

    try {
      params = atob(decodeURIComponent(encoded)).split('|') || [];
    } catch {
      params = [];
    }

    if (params.length == 4) {
      this.linkData = {
        principal: +params[0],
        interest: +params[1],
        startDate: params[2],
        endDate: params[3],
        timePeriodType: 'dates',
        compInt: 3,
      };

      this.autoSubmitTimeout = setTimeout(() => {
        if (this.showCalculatedData == false && this.form) {
          this.form.ngSubmit.emit();
        }
      });
    } else if (params.length == 2 && params[0] != '0' && params[1] != '0') {
      const clientID = params[0];
      const recordId = params[1];

      this.dataBaseService
        .getClientByKey(clientID)
        .then((res) => {
          if (!res) return;
          this.presentObj = res;
          const found = res.data?.find((record) => record.id == recordId);
          this.linkData = found
            ? { ...found }
            : { timePeriod: { d: null, m: null, y: null } };
          this.linkData.name = res.name;
          this.linkData.endDate =
            this.linkData.closedOn || this.commonService.today;
          this.linkData.timePeriodType = 'dates';
          this.linkData.compInt = 3;
        })
        .catch(() => {});
    } else {
      this.linkData.endDate = this.commonService.today;
      this.linkData.timePeriodType = 'dates';
      this.linkData.compInt = 3;
    }
  }

  changeCalcData(clientDetail?: any) {
    if (clientDetail) {
      this.linkData = { ...clientDetail };
      this.linkData.name = clientDetail?.name || this.presentObj?.name || '';
      this.linkData.endDate =
        this.linkData.closedOn || this.commonService.today;
    } else {
      this.linkData = {
        timePeriod: { d: null, m: null, y: null },
        endDate: this.commonService.today,
      };
    }

    this.linkData.timePeriodType = 'dates';
    this.linkData.compInt = 3;
    this.showCalculatedData = false;
  }

  ionViewWillLeave() {
    if (this.autoSubmitTimeout !== null) {
      clearTimeout(this.autoSubmitTimeout);
      this.autoSubmitTimeout = null;
    }
    if (this.resetTimeout !== null) {
      clearTimeout(this.resetTimeout);
      this.resetTimeout = null;
    }
  }

  generateTmFromPeriod(): number {
    const y = Number(this.timePeriodObject.y) || 0;
    const m = Number(this.timePeriodObject.m) || 0;
    const d = Number(this.timePeriodObject.d) || 0;
    if (y < 0 || m < 0 || d < 0) {
      return NaN;
    }
    const tm = y * 12 + m + d / 30;
    return tm > 0 ? tm : NaN;
  }

  generateStartEndDate(formRefValue: any): void {
    this.timePeriodObject.d = this.timePeriodObject.d || 0;
    this.timePeriodObject.m = this.timePeriodObject.m || 0;
    this.timePeriodObject.y = this.timePeriodObject.y || 0;

    const { y, m, d } = this.timePeriodObject;

    if (this.linkData.startDate) {
      const startDate = new Date(this.linkData.startDate);
      formRefValue.startDate = startDate;
      formRefValue.endDate = new Date(
        startDate.getFullYear() + y,
        startDate.getMonth() + m,
        startDate.getDate() + d,
      );
    } else {
      const endDate = this.linkData.endDate
        ? new Date(this.linkData.endDate)
        : new Date();
      formRefValue.startDate = new Date(
        endDate.getFullYear() - y,
        endDate.getMonth() - m,
        endDate.getDate() - d,
      );
      formRefValue.endDate = endDate;
    }
  }

  dateFormatter(date: Date): string {
    const localDate = new Date(
      date.getTime() - date.getTimezoneOffset() * 60000,
    );

    return localDate.toISOString().slice(0, 10);
  }

  onSubmit(formRef) {
    if (formRef.valid) {
      formRef.form.markAsPristine();

      if (formRef.value.timePeriodType === 'period') {
        this.timePeriodObject.tm = this.generateTmFromPeriod();
        this.generateStartEndDate(formRef.value);

        if (!isNaN(this.timePeriodObject.tm)) {
          this.linkData.startDate = this.dateFormatter(formRef.value.startDate);
          this.linkData.endDate = this.dateFormatter(formRef.value.endDate);
        }
      } else {
        this.timePeriodObject = this.calculationService.calculateTimePeriod(
          formRef.value.startDate,
          formRef.value.endDate,
        );
      }

      if (!isNaN(this.timePeriodObject.tm)) {
        this.intArray = this.calculationService.calculateTotalInterest(
          {
            principal: formRef.value.principal,
            rate: formRef.value.interest,
            startDate: formRef.value.startDate,
          },
          formRef.value.endDate,
          formRef.value.compInt,
        );
        this.finalInterest = this.intArray.reduce(
          (prev, curr) => prev + curr.intAmt,
          0,
        );

        this.showCalculatedData = true;
        this.saveCalcLogs(this.finalInterest);
        this.commonService.presentToast(
          'The interest has been calculated successfully.',
        );
      } else {
        this.showCalculatedData = false;
        this.dateInputErrorAlert(formRef.value.timePeriodType === 'dates');
      }
    }
  }

  saveCalcLogs(finalInterest) {
    if (this.calcsHistory[0]?.key == this.commonService.today) {
    } else {
      this.calcsHistory.unshift({
        key: this.commonService.today,
        value: [],
      });
    }

    const historyArr = this.calcsHistory[0].value;

    const index = historyArr.findIndex((calc) => {
      return (
        calc.principal === this.linkData.principal &&
        calc.interest === this.linkData.interest &&
        calc.startDate === this.linkData.startDate &&
        calc.endDate === this.linkData.endDate &&
        (calc.compInt ?? 3) === (this.linkData.compInt ?? 3)
      );
    });

    if (index > -1) {
      historyArr.splice(index, 1);
    }

    historyArr.unshift({
      ...this.linkData,
      id: this.linkData.id || Date.now(),
      finalInterest,
    });

    this.calcsHistory[0].value = historyArr;
    // Cap total stored calculation entries to satisfy firestore.rules (<= 500)
    const maxDays = 100;
    if (this.calcsHistory.length > maxDays) {
      this.calcsHistory = this.calcsHistory.slice(0, maxDays);
    }

    LocalStorageUtils.setItem(localStorConsts.calcsHistory, this.calcsHistory);
  }

  resetForm(formRef) {
    formRef.resetForm();
    this.linkData = {
      timePeriod: { d: null, m: null, y: null },
      endDate: this.commonService.today,
      timePeriodType: 'dates',
      compInt: 3,
    };
    this.timePeriodObject = { d: null, m: null, y: null, tm: null };
    this.intArray = [];
    this.finalInterest = 0;
    this.showCalculatedData = false;
    formRef.form.controls.timePeriodType?.setValue('dates');
    formRef.form.controls.compInt?.setValue(3);
    if (this.resetTimeout !== null) {
      clearTimeout(this.resetTimeout);
    }
    this.resetTimeout = setTimeout(() => {
      this.resetTimeout = null;
      formRef.form.controls.startDate?.setValue(null);
      formRef.form.controls.endDate?.setValue(this.commonService.today);
    });
  }

  dateInputErrorAlert(isDateType) {
    const alert = document.createElement('ion-alert');
    alert.cssClass = 'alertStyle';
    alert.header = isDateType
      ? 'Please check the dates'
      : 'Please check the time period';
    alert.message = isDateType
      ? 'The end date should be greater than the start date.'
      : 'At least one of the time period should be greater than 0.';
    alert.buttons = ['Ok'];
    document.body.appendChild(alert);
    return alert.present();
  }

  currencyFormatter(value) {
    return this.commonService.formatCurrency(value);
  }

  async shareToClipboard() {
    const clipboardText = this.generateResultHtml();
    await this.shareContentService.shareText(clipboardText);
  }

  loadHistory(eventData) {
    this.changeCalcData(eventData);
  }

  openHistory() {
    this.calcsHistoryComp.openModal();
  }

  routeToCalculator2() {
    this.router.navigate(['/calculator2']);
  }

  // prettier-ignore
  generateResultHtml() {
    const { principal, interest, startDate, endDate } = this.linkData;

    const { y, m, d, tm } = this.timePeriodObject;
    const separator = `------------------------------`;

    const lines: string[] = [
      `Principal : ${this.currencyFormatter(principal)}`,
      `Interest rate : ${interest}`,
      `End date : ${endDate}`,
      `Start date : ${startDate}`,
      `${separator}`,
      `Time period : ${y}y ${m}m ${d}d`,
      `${separator}`,
      `Time in months : ${tm.toFixed(2)}`,
    ];

    if (this.intArray.length === 1) {
      const interestAmt = this.intArray[0].intAmt;

      lines.push(
        `Total interest : ${this.currencyFormatter(interestAmt)}`,
        `${separator}`,
        `Total amount : ${this.currencyFormatter(interestAmt + principal)}`
      );
    } else {
      lines.push('Interest breakdown');
      this.intArray.forEach(({ start, end, intAmt }) => {
        lines.push(
          `${start}y - ${(+end).toFixed(2)}y : ${this.currencyFormatter(intAmt)}`
        );
      });

      lines.push(
        `Total interest : ${this.currencyFormatter(this.finalInterest)}`,
        `${separator}`,
        `Total amount : ${this.currencyFormatter(this.finalInterest + principal)}`
      );
    }

    const jsonString = `${principal}|${interest}|${startDate}|${endDate}`;
    const encoded = encodeURIComponent(btoa(jsonString));

    const serverURL = `https://clida3.web.app/calculator/${encoded}`;
    const localURL = `http://localhost:4200/calculator/${encoded}`;

    lines.push(`${separator}`, serverURL);

    return lines.join('\n');
  }

  generateResultHtml2() {
    const { principal, interest, startDate, endDate } = this.linkData;
    const { y, m, d, tm } = this.timePeriodObject;
    const lines: string[] = [
      `💰 *Interest Calculation Summary*`,
      ``,
      `Principal: ${this.currencyFormatter(principal)}`,
      `Interest Rate: ${interest}%`,
      `Period: ${startDate} → ${endDate}`,
      `Duration: ${y}y ${m}m ${d}d (${tm.toFixed(2)} months)`,
      ``,
    ];

    if (this.intArray.length === 1) {
      const interestAmt = this.intArray[0].intAmt;
      lines.push(
        `Interest Earned: ${this.currencyFormatter(interestAmt)}`,
        `*Total Amount: ${this.currencyFormatter(interestAmt + principal)}*`,
        ``,
      );
    } else {
      lines.push(`📊 *Interest Breakdown:*`);
      this.intArray.forEach(({ start, end, intAmt }) => {
        lines.push(
          `  Year ${start}-${(+end).toFixed(2)}: ${this.currencyFormatter(intAmt)}`,
        );
      });
      lines.push(
        ``,
        `Total Interest: ${this.currencyFormatter(this.finalInterest)}`,
        `*Total Amount: ${this.currencyFormatter(this.finalInterest + principal)}*`,
        ``,
      );
    }

    const jsonString = `${principal}|${interest}|${startDate}|${endDate}`;
    const encoded = encodeURIComponent(btoa(jsonString));
    const serverURL = `https://clida3.web.app/calculator/${encoded}`;

    lines.push(`🔗 View full details:`, serverURL);

    return lines.join('\n');
  }
}
