import { Injectable } from '@angular/core';
import LocalBase from 'localbase';

const LEASE_DB_NAME = 'leaseDB';
const LEASE_COLLECTION = 'leaseClients';

@Injectable({
  providedIn: 'root',
})
export class LeaseService {
  private db = new LocalBase(LEASE_DB_NAME);

  constructor() {
    this.db.config.debug = false;
  }

  getCurrentLeaseYear(referenceDate: Date = new Date()): number {
    // Lease year starts July 1 (month index 6 in JS).
    return referenceDate.getMonth() < 6
      ? referenceDate.getFullYear() - 1
      : referenceDate.getFullYear();
  }

  async getLeaseClients() {
    try {
      const result = await this.db.collection(LEASE_COLLECTION).get();
      return Array.isArray(result) ? result : [];
    } catch (e) {
      console.error('Error getting lease clients:', e);
      throw e;
    }
  }

  async cleanLeaseClients() {
    try {
      const leases = await this.getLeaseClients();
      for (const lease of leases) {
        if (!lease?.closedTrans?.length) continue;
        const sorted = [...lease.closedTrans].sort((a, b) => b.year - a.year);
        lease.closedTrans = sorted;
        lease.lastPaidYear = sorted[0].year;
        await this.saveLeaseClients(lease, { preserveTimestamp: true });
      }
    } catch (e) {
      console.error('Error cleaning lease clients:', e);
      throw e;
    }
  }

  async saveLeaseClients(
    client,
    options?: { preserveTimestamp?: boolean },
  ) {
    try {
      const payload = options?.preserveTimestamp
        ? { ...client }
        : {
            ...client,
            lastModifiedOn: Date.now(),
          };
      const existing = await this.db
        .collection(LEASE_COLLECTION)
        .doc({ id: payload.id })
        .get();
      if (existing) {
        await this.db
          .collection(LEASE_COLLECTION)
          .doc({ id: payload.id })
          .update(payload);
      } else {
        await this.db.collection(LEASE_COLLECTION).add(payload);
      }
    } catch (e) {
      console.error('Error saving lease client:', e);
      throw e;
    }
  }

  async deleteLeaseClient(id: number) {
    try {
      await this.db.collection(LEASE_COLLECTION).doc({ id }).delete();
    } catch (e) {
      console.error('Error deleting lease client:', e);
      throw e;
    }
  }

  async deleteDataBase() {
    return this.db.delete();
  }

  async upLoadToCloud() {
    const clients = await this.getLeaseClients();

    if (clients.length === 0) return;

    const payload = {
      name: 'LEASE_CLIENTS',
      data: clients,
    };

    return payload;
  }

  async restoreFromCloud(cloudData: Array<any>, replaceStatus = false) {
    if (!Array.isArray(cloudData)) return;
    if (replaceStatus) {
      await this.db.collection(LEASE_COLLECTION).set(cloudData);
      return;
    }
    if (cloudData.length === 0) return;
    for (const record of cloudData) {
      await this.saveLeaseClients(record, { preserveTimestamp: true });
    }
  }
}
