export interface LogEntry {
  timestamp: Date | string;
  level: 'error' | 'warn' | 'log';
  message: string;
  stack?: string;
}
