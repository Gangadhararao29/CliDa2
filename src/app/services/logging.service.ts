import { Injectable } from '@angular/core';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';

export const MAX_OPERATION_LOGS = 2000;
export const MAX_CALC_LOGS = 500;

@Injectable({
  providedIn: 'root',
})
export class LoggingService {
  get today(): string {
    return new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  }

  addOperationLog(operation, oldData, newData, index = null) {
    this.markAsModified();
    const stored = LocalStorageUtils.getItem(localStorConsts.logs);
    const logData = Array.isArray(stored) ? stored : [];

    switch (operation) {
      case 'new':
        logData.push({
          operation,
          modifiedOn: this.today,
          data: { name: newData.name, ...newData.data[0] },
        });
        break;

      case 'edit':
        logData.push({
          operation,
          modifiedOn: this.today,
          orgData: { name: oldData.name, ...oldData.data[index] },
          newData,
        });
        break;

      case 'delete': {
        const recordIndex =
          typeof index === 'number' && index >= 0 ? index : 0;
        logData.push({
          operation,
          modifiedOn: this.today,
          data: { name: oldData.name, ...oldData.data[recordIndex] },
        });
        break;
      }

      case 'edit - approve':
        logData.push({
          operation,
          modifiedOn: this.today,
          orgData: oldData,
          newData,
        });
        break;

      case 'bulk approve':
      case 'bulk delete':
      case 'bulk new':
        logData.push({
          operation,
          modifiedOn: this.today,
          bulkData: newData,
        });
        break;
    }

    const cappedLogs =
      logData.length > MAX_OPERATION_LOGS
        ? logData.slice(-MAX_OPERATION_LOGS)
        : logData;
    LocalStorageUtils.setItem(localStorConsts.logs, cappedLogs);
  }

  markAsModified() {
    LocalStorageUtils.setStringItem(
      localStorConsts.lastDataModified,
      new Date().toISOString(),
    );
  }

  formatLogDataForUI() {
    const storedLogs = LocalStorageUtils.getItem(localStorConsts.logs);
    const rawLogData = Array.isArray(storedLogs)
      ? [...storedLogs].reverse()
      : [];

    return rawLogData
      .map((log) => {
        if (!log) return null;
        switch (log.operation) {
          case 'new':
          case 'delete':
            if (!log.data) return null;
            return {
              operation: log.operation,
              name: log.data.name,
              interest: log.data.interest,
              startDate: log.data.startDate,
              principal: Number(log.data.principal) || 0,
            };
          case 'edit':
          case 'edit - approve':
            if (!log.orgData || !log.newData) return null;
            return {
              operation: log.operation,
              name: log.orgData.name,
              interest: log.newData.interest,
              startDate: log.newData.startDate,
              principal: Number(log.newData.principal) || 0,
            };

          case 'bulk approve':
          case 'bulk new':
          case 'bulk delete': {
            const bulkItems = Array.isArray(log.bulkData?.data)
              ? log.bulkData.data
              : [];
            if (!bulkItems.length) return null;
            return {
              operation: log.operation,
              name: log.bulkData.name,
              interest: bulkItems[0]?.interest,
              startDate: bulkItems[0]?.startDate,
              principal: bulkItems.reduce(
                (acc, curr) => acc + (Number(curr?.principal) || 0),
                0,
              ),
            };
          }
          default:
            return null;
        }
      })
      .filter((entry) => entry !== null);
  }
}
