// Local Storage Keys
export const localStorConsts = {
  calcsHistory: 'calcsHistory',
  theme: 'theme',
  logs: 'logs',
  consoleLogs: 'console_logs',
  lastDataModified: 'lastDataModified',
  sortAndFilterParams: 'sortAndFilterParams',
  transactionPresets: 'transaction_presets',
  notificationSettings: 'notification_settings',
  appNotifications: 'app_notifications',
  notificationLastCheck: 'notification_last_check',
  dashPref: 'dashPref',
  isOldStyle: 'isOldStyle',
  tabSection: 'tabSection',
  // leaseClients: 'leaseClients',
  lastCloudSync: 'lastCloudSync',
  autoBackupSettings: 'autoBackupSettings',
  lastAutoBackup: 'lastAutoBackup',
  deviceId: 'clida_device_id',
} as const;

// Utility functions for localStorage
export class LocalStorageUtils {
  static getItem<T = any>(key: string): T | null {
    try {
      const item = localStorage.getItem(key);
      if (item === null) return null;
      return JSON.parse(item) as T;
    } catch {
      return null;
    }
  }

  static setItem(key: string, value: any): void {
    try {
      if (value === undefined) {
        localStorage.removeItem(key);
        return;
      }
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  static removeItem(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  }

  static getStringItem(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  static setStringItem(key: string, value: string | null | undefined): void {
    try {
      if (value === null || value === undefined) {
        localStorage.removeItem(key);
        return;
      }
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
}
