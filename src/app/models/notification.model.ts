export interface PaymentNotification {
  id: string;
  recordId?: string;
  key: string;
  name: string;
  principal: string;
  startDate: Date;
  read: boolean;
  createdAt: Date;
  body: string;
}

export interface NotificationSettings {
  enabled: boolean;
  notifyBeforeMonths: number; // Lead time before threshold (1, 4, 6 months)
  minimumAgeYears: number; // Minimum transaction age (1, 2, 3 years)
  reminderIntervalMonths: number; // Reminder frequency (1, 2, 3 months)
}

export interface ReminderCheckResult {
  trigger: boolean;
  targetYear?: number;
  monthsLeft?: number;
}
