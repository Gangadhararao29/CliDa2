import { Injectable, OnDestroy, signal } from '@angular/core';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';
import { LogEntry } from '../models/console-log.model';

@Injectable({ providedIn: 'root' })
export class ConsoleLogService implements OnDestroy {
  private readonly storageKey = localStorConsts.consoleLogs;
  private readonly maxEntries = 20;
  private entries: LogEntry[] = [];
  private logsSignal = signal<LogEntry[]>([]);
  readonly logs = this.logsSignal.asReadonly();
  private pendingSignalTimer: ReturnType<typeof setTimeout> | null = null;
  private isAdding = false;
  private isConsolePatched = false;
  private readonly originalError = console.error;
  private readonly originalWarn = console.warn;

  private readonly handleWindowError = (event: ErrorEvent) => {
    if (!event.message && !event.error) {
      return;
    }
    this.add({
      timestamp: new Date(),
      level: 'error',
      message: event.message || this.stringify(event.error),
      stack: event.error?.stack,
    });
  };

  private readonly handleUnhandledRejection = (
    event: PromiseRejectionEvent,
  ) => {
    this.add({
      timestamp: new Date(),
      level: 'error',
      message: `Unhandled promise rejection: ${this.stringify(event.reason)}`,
      stack: event.reason?.stack,
    });
  };

  constructor() {
    this.interceptConsole();
    this.interceptWindowErrors();

    const storedLogs = this.loadFromStorage();
    this.entries = storedLogs.length ? storedLogs : this.getDefaultLogs();
    this.logsSignal.set(this.entries);
    this.persistLogs(this.entries);
  }

  ngOnDestroy() {
    if (this.pendingSignalTimer !== null) {
      clearTimeout(this.pendingSignalTimer);
      this.pendingSignalTimer = null;
    }
    window.removeEventListener('error', this.handleWindowError);
    window.removeEventListener(
      'unhandledrejection',
      this.handleUnhandledRejection,
    );
    if (this.isConsolePatched) {
      console.error = this.originalError;
      console.warn = this.originalWarn;
      this.isConsolePatched = false;
    }
  }

  initialize() {
    console.log('[ConsoleLogService]', 'Initializing...');
  }

  /**
   * Writes directly to the original console.error without re-recording
   * (useful for GlobalErrorHandler to avoid duplicate entries).
   */
  logToNativeConsoleError(...args: any[]) {
    this.originalError.apply(console, args);
  }

  add(entry: LogEntry) {
    if (this.isAdding) return;

    this.isAdding = true;
    try {
      this.entries = [...this.entries, entry].slice(-this.maxEntries);
      this.persistLogs(this.entries);
      // Defer signal writes so console/error hooks firing during template rendering never trigger NG0600.
      this.scheduleSignalUpdate(this.entries);
    } finally {
      this.isAdding = false;
    }
  }

  clear() {
    if (this.pendingSignalTimer !== null) {
      clearTimeout(this.pendingSignalTimer);
      this.pendingSignalTimer = null;
    }
    this.entries = [];
    this.logsSignal.set([]);
    this.persistLogs([]);
  }

  private scheduleSignalUpdate(logs: LogEntry[]) {
    if (this.pendingSignalTimer !== null) {
      clearTimeout(this.pendingSignalTimer);
    }
    this.pendingSignalTimer = setTimeout(() => {
      this.pendingSignalTimer = null;
      this.logsSignal.set(logs);
    }, 0);
  }

  private getDefaultLogs(): LogEntry[] {
    return [];
  }

  private loadFromStorage(): LogEntry[] {
    try {
      const storedLogs = LocalStorageUtils.getItem<LogEntry[]>(this.storageKey);
      if (!storedLogs || !Array.isArray(storedLogs)) {
        return [];
      }

      return storedLogs
        .filter((entry) => entry && typeof entry.message === 'string')
        .map((entry) => ({
          ...entry,
          timestamp: entry.timestamp ? new Date(entry.timestamp) : new Date(),
        })) as LogEntry[];
    } catch {
      return [];
    }
  }

  private persistLogs(logs: LogEntry[]) {
    try {
      LocalStorageUtils.setItem(
        this.storageKey,
        logs.map((entry) => ({
          ...entry,
          timestamp:
            entry.timestamp instanceof Date
              ? entry.timestamp.toISOString()
              : entry.timestamp,
        })),
      );
    } catch {
      // Ignore storage failures and keep the in-memory list as the source of truth.
    }
  }

  private interceptConsole() {
    if (this.isConsolePatched) {
      return;
    }
    this.isConsolePatched = true;

    console.error = (...args: any[]) => {
      // console.log('from error console', args);
      this.originalError.apply(console, args);

      const stacks = args
        .map((a) => a?.stack)
        .filter(Boolean)
        .join('\n');

      this.add({
        timestamp: new Date(),
        level: 'error',
        message: args.map((a) => this.stringify(a)).join(' '),
        stack: stacks || undefined,
      });
    };

    console.warn = (...args: any[]) => {
      // console.log('from warn console', args);
      this.originalWarn.apply(console, args);

      this.add({
        timestamp: new Date(),
        level: 'warn',
        message: args.map((a) => this.stringify(a)).join('\n'),
      });
    };
  }

  private interceptWindowErrors() {
    window.addEventListener('error', this.handleWindowError);
    window.addEventListener(
      'unhandledrejection',
      this.handleUnhandledRejection,
    );
  }

  private stringify(val: any): string {
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    if (typeof val === 'string') return val;
    if (val instanceof Error) {
      return val.message || val.toString();
    }
    if (typeof val === 'object') {
      try {
        return JSON.stringify(val);
      } catch {
        return String(val);
      }
    }
    return String(val);
  }
}
