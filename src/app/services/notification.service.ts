import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import { BehaviorSubject, Observable, combineLatest, map } from 'rxjs';
import {
  NotificationSettings,
  PaymentNotification,
  ReminderCheckResult,
} from '../models/notification.model';
import { DataBaseService } from './data-base.service';
import { LocalStorageUtils, localStorConsts } from '../shared/local-storage';

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  /**
   * Testing flag: when `true`, notifications are still evaluated, saved, and
   * shown inside the app, but no device notifications or permission prompts
   * are sent.
   */
  private readonly SKIP_DEVICE_NOTIFICATIONS = false;

  private readonly isNative = Capacitor.isNativePlatform();
  private listenersInitialized = false;
  private isChecking = false;
  private pendingRecheck = false;

  readonly defaults: NotificationSettings = {
    enabled: false,
    notifyBeforeMonths: 6,
    minimumAgeYears: 3,
    reminderIntervalMonths: 2,
  };

  private readonly notificationsSubject = new BehaviorSubject<PaymentNotification[]>([]);
  readonly notifications$ = this.notificationsSubject.asObservable();
  private readonly settingsSubject: BehaviorSubject<NotificationSettings>;
  readonly unreadCount$: Observable<number>;

  constructor(
    private router: Router,
    private dataBaseService: DataBaseService,
  ) {
    this.settingsSubject = new BehaviorSubject<NotificationSettings>(
      this.getSettings(),
    );
    this.unreadCount$ = combineLatest([
      this.notificationsSubject,
      this.settingsSubject,
    ]).pipe(
      map(([notifications, settings]) =>
        settings.enabled ? notifications.filter((n) => !n.read).length : 0,
      ),
    );
    this.notificationsSubject.next(this.getAllNotifications());
  }

  // ---------------------------------------------------------------------------
  // Settings & Permissions
  // ---------------------------------------------------------------------------

  getSettings(): NotificationSettings {
    try {
      const stored = LocalStorageUtils.getStringItem(
        localStorConsts.notificationSettings,
      );
      return stored
        ? { ...this.defaults, ...JSON.parse(stored) }
        : { ...this.defaults };
    } catch {
      return { ...this.defaults };
    }
  }

  saveSettings(settings: NotificationSettings): void {
    const normalized: NotificationSettings = { ...this.defaults, ...settings };
    LocalStorageUtils.setItem(localStorConsts.notificationSettings, normalized);
    this.settingsSubject.next(normalized);
  }

  async requestPermission(requested?: boolean): Promise<boolean> {
    const settings = this.getSettings();
    if (!(settings.enabled || requested)) return false;

    if (this.SKIP_DEVICE_NOTIFICATIONS) {
      return true;
    }

    if (this.isNative) {
      try {
        const current = await LocalNotifications.checkPermissions();
        if (current.display === 'granted') return true;
        const result = await LocalNotifications.requestPermissions();
        return result.display === 'granted';
      } catch (e) {
        console.error('Error requesting permissions', e);
        return false;
      }
    }

    if ('Notification' in window) {
      if (Notification.permission === 'granted') return true;
      if (Notification.permission === 'denied') return false;
      try {
        const permission = await Notification.requestPermission();
        return permission === 'granted';
      } catch (e) {
        console.error('Error requesting web notification permissions', e);
        return false;
      }
    }

    return false;
  }

  initializeListeners(): void {
    if (
      !this.isNative ||
      this.SKIP_DEVICE_NOTIFICATIONS ||
      this.listenersInitialized
    ) {
      return;
    }

    this.listenersInitialized = true;
    LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (action) => {
        const data = action.notification.extra;
        if (data?.notificationId) {
          this.markAsRead(data.notificationId);
        }
        if (data?.clientId) {
          this.router.navigate([
            '/clients-list',
            'client-details',
            data.clientId,
          ]);
        }
      },
    );
  }

  // ---------------------------------------------------------------------------
  // Reminder Evaluation & Daily Check Flow
  // ---------------------------------------------------------------------------

  async initializeNotificationCheck(): Promise<void> {
    if (this.isChecking) {
      this.pendingRecheck = true;
      return;
    }

    console.log('[NotificationService] Initializing notification check...');
    if (!this.getSettings().enabled) return;

    const nextCheckDate = this.getNextCheckDate();
    const today = this.startOfDay(new Date());
    if (today < nextCheckDate) return;

    this.isChecking = true;
    try {
      const clients = await this.dataBaseService.getAllClientsDataWithKeys();
      await this.processNotificationsBatch(
        nextCheckDate,
        today,
        Array.isArray(clients) ? clients : [],
      );
    } catch (err) {
      console.error(
        '[NotificationService] Error initializing notification check',
        err,
      );
    } finally {
      this.isChecking = false;
      if (this.pendingRecheck) {
        this.pendingRecheck = false;
        void this.initializeNotificationCheck();
      }
    }
  }

  getNextCheckDate(): Date {
    const stored = LocalStorageUtils.getStringItem(
      localStorConsts.notificationLastCheck,
    );
    const lastDate = this.parseLocalDate(stored);
    if (!lastDate) {
      return this.startOfDay(new Date());
    }

    lastDate.setDate(lastDate.getDate() + 1);
    return lastDate;
  }

  markCheckComplete(date: Date = new Date()): void {
    LocalStorageUtils.setStringItem(
      localStorConsts.notificationLastCheck,
      this.formatLocalDateKey(this.startOfDay(date)),
    );
  }

  shouldTriggerReminder(
    startDate: Date | string,
    checkDate: Date | string,
  ): ReminderCheckResult {
    const settings = this.getSettings();
    if (!settings.enabled) return { trigger: false };

    const normalizedStart = this.parseLocalDate(startDate);
    const checkMidnight = this.parseLocalDate(checkDate);
    if (!normalizedStart || !checkMidnight) return { trigger: false };

    const minimumMonthsRequired = settings.minimumAgeYears * 12;
    const intervalMonths = this.getReminderIntervalMonths(settings);

    let beforeMonths = settings.notifyBeforeMonths;
    while (beforeMonths >= 0) {
      const targetMonths = minimumMonthsRequired - beforeMonths;
      if (targetMonths >= 0) {
        const milestoneDate = this.addMonths(normalizedStart, targetMonths);
        if (checkMidnight.getTime() === milestoneDate.getTime()) {
          return {
            trigger: true,
            targetYear: settings.minimumAgeYears,
            monthsLeft: beforeMonths,
          };
        }
      }
      beforeMonths -= intervalMonths;
    }

    return { trigger: false };
  }

  async schedulePaymentReminder(
    key: string,
    recordId: string,
    name: string,
    principal: number,
    startDate: Date,
    targetYear: number,
    monthsLeft: number,
    checkDate: Date,
  ): Promise<void> {
    const formattedPrincipal = principal.toLocaleString('en-IN');
    const normalizedCheckDate = this.startOfDay(checkDate);
    const isToday =
      normalizedCheckDate.getTime() === this.startOfDay(new Date()).getTime();

    const notification: PaymentNotification = {
      id: `reminder_${recordId}_${this.formatLocalDateKey(normalizedCheckDate)}`,
      recordId: String(recordId),
      key,
      name,
      principal: formattedPrincipal,
      startDate,
      read: false,
      createdAt: isToday ? new Date() : normalizedCheckDate,
      body: this.buildPaymentReminderBody(
        name,
        formattedPrincipal,
        targetYear,
        monthsLeft,
      ),
    };

    const saved = this.saveNotification(notification);
    if (!saved || this.SKIP_DEVICE_NOTIFICATIONS) {
      return;
    }

    await this.dispatchDeviceNotification(notification, recordId);
  }

  addMonths(date: Date, months: number): Date {
    const result = this.startOfDay(date);
    const originalDay = result.getDate();
    result.setMonth(result.getMonth() + months);
    if (result.getDate() !== originalDay) {
      result.setDate(0);
    }
    return this.startOfDay(result);
  }

  // ---------------------------------------------------------------------------
  // In-App Notification Store
  // ---------------------------------------------------------------------------

  getAllNotifications(): PaymentNotification[] {
    const stored = LocalStorageUtils.getItem(localStorConsts.appNotifications);
    return Array.isArray(stored) ? stored : [];
  }

  getUnreadCount(): number {
    if (!this.getSettings().enabled) return 0;
    return this.getAllNotifications().filter((n) => !n.read).length;
  }

  markAsRead(id: string): void {
    const notifications = this.getAllNotifications();
    let updated = false;
    const next = notifications.map((n) => {
      if (n.id === id && !n.read) {
        updated = true;
        return { ...n, read: true };
      }
      return n;
    });

    if (updated) {
      this.persistNotifications(next);
    }
  }

  markAllAsRead(): void {
    const notifications = this.getAllNotifications();
    if (!notifications.some((n) => !n.read)) return;

    this.persistNotifications(notifications.map((n) => ({ ...n, read: true })));
  }

  dismissNotification(id: string): void {
    const next = this.getAllNotifications().filter((n) => n.id !== id);
    this.persistNotifications(next);
  }

  clearAllNotifications(): void {
    LocalStorageUtils.removeItem(localStorConsts.appNotifications);
    this.notificationsSubject.next([]);
  }

  // ---------------------------------------------------------------------------
  // Batch Processing & Suppression Helpers
  // ---------------------------------------------------------------------------

  private async processNotificationsBatch(
    nextCheckDate: Date,
    today: Date,
    clients: any[],
  ): Promise<void> {
    const current = this.startOfDay(nextCheckDate);
    while (current <= today) {
      if (this.pendingRecheck) break;

      try {
        await this.checkNotificationsForDate(new Date(current), clients);
      } catch (err) {
        console.error('[NotificationService] Error in notification batch', err);
      }

      if (this.pendingRecheck) break;
      this.markCheckComplete(new Date(current));
      current.setDate(current.getDate() + 1);
    }
  }

  private async checkNotificationsForDate(
    checkDate: Date,
    clients: any[],
  ): Promise<void> {
    console.log(
      `[NotificationService] Checking for notifications on ${checkDate.toDateString()}`,
    );

    for (const client of clients) {
      const records = client?.data?.data;
      if (!client?.key || !Array.isArray(records)) continue;

      const clientName = client.data.name || 'Unknown Client';

      for (let i = 0; i < records.length; i++) {
        const record = records[i];
        if (!record || record.closedOn || !record.startDate) continue;

        const startDate = this.parseLocalDate(record.startDate);
        if (!startDate) continue;

        const shouldNotify = this.shouldTriggerReminder(startDate, checkDate);
        if (!shouldNotify.trigger) continue;

        const recordId =
          record.id !== undefined && record.id !== null
            ? String(record.id)
            : `${client.key}_${i}`;

        if (this.shouldSuppressNotification(recordId, checkDate)) {
          console.log(
            `[NotificationService] Notification suppressed for transaction ${recordId} on ${checkDate.toDateString()}`,
          );
          continue;
        }

        await this.schedulePaymentReminder(
          client.key,
          recordId,
          clientName,
          Number(record.principal) || 0,
          startDate,
          shouldNotify.targetYear!,
          shouldNotify.monthsLeft!,
          checkDate,
        );
      }
    }
  }

  private shouldSuppressNotification(
    transactionId: string | number,
    checkDate: Date,
  ): boolean {
    const intervalMonths = this.getReminderIntervalMonths(this.getSettings());
    const targetId = String(transactionId);

    const latestTimestamp = this.getAllNotifications()
      .filter((n) => this.matchesRecordId(n, targetId))
      .reduce<number | null>((maxTs, n) => {
        const parsed = this.parseLocalDate(n.createdAt);
        if (!parsed) return maxTs;
        const ts = parsed.getTime();
        return maxTs === null || ts > maxTs ? ts : maxTs;
      }, null);

    if (latestTimestamp === null) return false;

    const checkMidnight = this.startOfDay(checkDate);
    const nextAllowedDate = this.addMonths(
      new Date(latestTimestamp),
      intervalMonths,
    );
    return checkMidnight.getTime() < nextAllowedDate.getTime();
  }

  private matchesRecordId(
    notification: PaymentNotification,
    targetId: string,
  ): boolean {
    if (notification.recordId !== undefined) {
      return String(notification.recordId) === targetId;
    }
    return notification.id.split('_')[1] === targetId;
  }

  private getReminderIntervalMonths(settings: NotificationSettings): number {
    return Math.max(
      1,
      settings.reminderIntervalMonths || this.defaults.reminderIntervalMonths,
    );
  }

  // ---------------------------------------------------------------------------
  // Notification Formatting, Persistence & Device Dispatch
  // ---------------------------------------------------------------------------

  private buildPaymentReminderBody(
    name: string,
    principal: string,
    targetYear: number,
    monthsLeft: number,
  ): string {
    if (monthsLeft > 0) {
      return `${name}: ₹${principal} | Approaching ${targetYear}y in ${monthsLeft} month${monthsLeft === 1 ? '' : 's'}`;
    }

    if (monthsLeft === 0) {
      return `${name}: ₹${principal} | Reached ${targetYear}y milestone`;
    }

    const monthsPast = Math.abs(monthsLeft);
    return `${name}: ₹${principal} | Crossed ${targetYear}y by ${monthsPast} month${monthsPast === 1 ? '' : 's'}`;
  }

  private saveNotification(notification: PaymentNotification): boolean {
    const notifications = this.getAllNotifications();
    if (notifications.some((n) => n.id === notification.id)) {
      return false;
    }

    this.persistNotifications([notification, ...notifications]);
    return true;
  }

  private persistNotifications(notifications: PaymentNotification[]): void {
    LocalStorageUtils.setItem(localStorConsts.appNotifications, notifications);
    this.notificationsSubject.next(notifications);
  }

  private async dispatchDeviceNotification(
    notification: PaymentNotification,
    recordId: string,
  ): Promise<void> {
    if (this.isNative) {
      try {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') return;

        await LocalNotifications.schedule({
          notifications: [
            {
              id: this.toNotificationIntId(recordId),
              title: 'Payment Reminder',
              body: notification.body,
              extra: {
                clientId: notification.key,
                notificationId: notification.id,
              },
            },
          ],
        });
      } catch (e) {
        console.error('Error scheduling native notification', e);
      }
      return;
    }

    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const webNotification = new Notification('Payment Reminder', {
          body: notification.body,
          data: {
            clientId: notification.key,
            notificationId: notification.id,
          },
        });

        webNotification.onclick = () => {
          window.focus();
          this.markAsRead(notification.id);
          this.router.navigate([
            '/clients-list',
            'client-details',
            notification.key,
          ]);
        };
      } catch (e) {
        console.error('Error showing web notification', e);
      }
    }
  }

  private toNotificationIntId(recordId: string | number): number {
    const num = Number(recordId);
    if (Number.isFinite(num) && num > 0) {
      return (Math.floor(num) % 2147483646) + 1;
    }
    let hash = 0;
    const str = String(recordId ?? '');
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) | 0;
    }
    return (Math.abs(hash) % 2147483646) + 1;
  }

  // ---------------------------------------------------------------------------
  // Date Utilities
  // ---------------------------------------------------------------------------

  private parseLocalDate(value: Date | string | null | undefined): Date | null {
    if (!value) return null;

    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : this.startOfDay(value);
    }

    if (typeof value === 'string') {
      const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
      if (isoDateMatch) {
        const year = Number(isoDateMatch[1]);
        const month = Number(isoDateMatch[2]) - 1;
        const day = Number(isoDateMatch[3]);
        const parsed = new Date(year, month, day);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      }

      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : this.startOfDay(parsed);
    }

    return null;
  }

  private startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  private formatLocalDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
