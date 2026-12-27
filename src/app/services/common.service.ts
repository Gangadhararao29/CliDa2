import { Injectable } from '@angular/core';
import {
  LoadingController,
  LoadingOptions,
  ToastController,
} from '@ionic/angular';
import { Subject } from 'rxjs';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';

@Injectable({
  providedIn: 'root',
})
export class CommonService {
  get today(): string {
    return new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  }
  pageRefreshEmitter = new Subject<any>();
  loadingInstance: HTMLIonLoadingElement | null = null;

  constructor(
    private toastController: ToastController,
    private loadingController: LoadingController,
  ) {}

  // UI / loading helpers
  async presentToast(
    message,
    cssClass = 'successToastClass',
    icon = 'checkmark-outline',
  ) {
    const toast = await this.toastController.create({
      message,
      position: 'top',
      duration: 2800,
      animated: true,
      cssClass,
      icon,
    });
    toast.present();
  }

  async presentLoading(message = 'Loading...', duration = 5000) {
    const loadingConfig: LoadingOptions = {
      animated: true,
      spinner: 'lines',
      message,
      duration,
    };

    this.loadingInstance = await this.loadingController.create(loadingConfig);
    this.loadingInstance.present();
  }

  async dismissLoading() {
    if (this.loadingInstance) {
      await this.loadingInstance.dismiss();
      this.loadingInstance = null;
    }
  }

  getCommentHeight(event) {
    event.target.style.height = 0;
    event.target.style.height = `${event.target.scrollHeight}px`;
  }

  // Theme / local preferences
  getTheme(): 'light' | 'dark' {
    let theme = LocalStorageUtils.getStringItem(localStorConsts.theme);
    const preferColorMode = window.matchMedia('(prefers-color-scheme: dark)');
    if (!theme || theme === 'auto') {
      theme = preferColorMode.matches ? 'dark' : 'light';
    }
    return theme === 'dark' ? 'dark' : 'light';
  }

  applyTheme(themePreference?: string | null): 'light' | 'dark' {
    const pref =
      themePreference ??
      LocalStorageUtils.getStringItem(localStorConsts.theme) ??
      'auto';

    const resolvedTheme: 'light' | 'dark' =
      pref === 'dark'
        ? 'dark'
        : pref === 'light'
          ? 'light'
          : window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light';

    document.body.classList.toggle('dark', resolvedTheme === 'dark');
    document.documentElement.setAttribute('data-bs-theme', resolvedTheme);
    document.documentElement.style.colorScheme = resolvedTheme;
    return resolvedTheme;
  }

  getUserPreferences() {
    const theme = LocalStorageUtils.getStringItem(localStorConsts.theme);
    const dashPref = LocalStorageUtils.getStringItem(localStorConsts.dashPref);
    const oldStyle = LocalStorageUtils.getStringItem(
      localStorConsts.isOldStyle,
    );
    const tabSection = LocalStorageUtils.getStringItem(
      localStorConsts.tabSection,
    );
    const logs = LocalStorageUtils.getItem(localStorConsts.logs);
    const calcLogs = LocalStorageUtils.getItem(localStorConsts.calcsHistory);

    return {
      userPreferences: { theme, dashPref, oldStyle, tabSection },
      logs,
      calcLogs,
    };
  }

  setUserPreferences(preferences) {
    const { userPreferences, logs, calcLogs } = preferences;

    LocalStorageUtils.setStringItem(
      localStorConsts.theme,
      userPreferences.theme,
    );
    LocalStorageUtils.setStringItem(
      localStorConsts.dashPref,
      userPreferences.dashPref,
    );
    LocalStorageUtils.setStringItem(
      localStorConsts.isOldStyle,
      userPreferences.oldStyle,
    );
    LocalStorageUtils.setStringItem(
      localStorConsts.tabSection,
      userPreferences.tabSection,
    );

    LocalStorageUtils.setItem(localStorConsts.logs, logs || []);
    LocalStorageUtils.setItem(localStorConsts.calcsHistory, calcLogs || []);
  }

  // Generic data helpers
  formatToTitleCase(name: string) {
    const trimmedName = name?.trim();
    return trimmedName.replace(
      /(^\w|\s\w)(\S*)/g,
      (_, m1, m2) => m1.toUpperCase() + m2.toLowerCase(),
    );
  }

  replaceUndefinedWithNull(obj) {
    for (const key in obj) {
      if (
        Object.prototype.hasOwnProperty.call(obj, key) &&
        obj[key] === undefined
      ) {
        obj[key] = null;
      }
    }
    return obj;
  }

  formatCurrency(value: number | null | undefined): string {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return '';
    }

    const formattedValue = new Intl.NumberFormat('en-IN').format(
      Math.round(Number(value) * 100) / 100,
    );
    return `₹ ${formattedValue}`;
  }

  currencyFormatter(value: number | null | undefined): string {
    return this.formatCurrency(value);
  }
}
