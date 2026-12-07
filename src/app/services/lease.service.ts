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

  async getLeaseClients() {
    try {
      return await this.db.collection(LEASE_COLLECTION).get();
    } catch (e) {
      console.error('Error getting lease clients:', e);
      return [];
    }
  }

  async cleanLeaseClients() {
    try {
      const leases = await this.getLeaseClients();
      for (const lease of leases) {
        if (!lease?.closedTrans?.length) continue;
        lease.closedTrans = lease.closedTrans.sort((a, b) => b.year - a.year);
        lease.lastPaidYear = lease.closedTrans[0].year;
        await this.saveLeaseClients(lease);
      }
    } catch (e) {
      console.error('Error cleaning lease clients:', e);
    }
  }

  async saveLeaseClients(client) {
    try {
      const existing = await this.db
        .collection(LEASE_COLLECTION)
        .doc({ id: client.id })
        .get();
      if (existing) {
        await this.db
          .collection(LEASE_COLLECTION)
          .doc({ id: client.id })
          .update(client);
      } else {
        await this.db.collection(LEASE_COLLECTION).add(client);
      }
    } catch (e) {
      console.error('Error saving lease client:', e);
    }
  }

  async deleteLeaseClient(id: number) {
    try {
      await this.db.collection(LEASE_COLLECTION).doc({ id }).delete();
    } catch (e) {
      console.error('Error deleting lease client:', e);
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
    if (!Array.isArray(cloudData) || cloudData.length === 0) return;
    if (replaceStatus) {
      await this.db.collection(LEASE_COLLECTION).set(cloudData);
      return;
    }
    for (const record of cloudData) {
      await this.saveLeaseClients(record);
    }
  }
}
