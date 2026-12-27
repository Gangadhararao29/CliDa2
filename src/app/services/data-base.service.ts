import { Injectable } from '@angular/core';
import LocalBase from 'localbase';
import { CommonService } from './common.service';
import { LoggingService } from './logging.service';

@Injectable({
  providedIn: 'root',
})
export class DataBaseService {
  db = new LocalBase('clida');

  constructor(
    private commonService: CommonService,
    private loggingService: LoggingService,
  ) {
    this.db.config.debug = false;
  }

  async getAllClientsDataWithKeys() {
    return this.db.collection('clientsData').get({ keys: true });
  }

  async getAllClientsData() {
    return this.db.collection('clientsData').get();
  }

  async getClientByKey(key) {
    return this.db.collection('clientsData').doc(key).get();
  }

  async saveNewClient(newClient) {
    return this.db.collection('clientsData').add(newClient);
  }

  async updateClientByKey(key, clientData) {
    return this.db.collection('clientsData').doc(key).update(clientData);
  }

  async deleteClientByKey(id) {
    return this.db.collection('clientsData').doc(id).delete();
  }

  async deleteDataBase() {
    return this.db.delete();
  }

  async getClientByName(name) {
    return this.db.collection('clientsData').doc({ name }).get();
  }

  async updateClientRecordByName(clientData) {
    return this.db
      .collection('clientsData')
      .doc({ name: clientData.name })
      .update(clientData);
  }

  async bulkUpdateClientByKey(key, clientData, action) {
    const cleanDoc = {
      ...clientData,
      data: Array.isArray(clientData?.data) ? [...clientData.data] : [],
    };
    delete cleanDoc.id;

    switch (action) {
      case 'approve': {
        const approvedRecords = cleanDoc.data.filter((r) => r?.bulkApproved);
        cleanDoc.data = cleanDoc.data.map(({ bulkApproved, ...rest }) => rest);
        cleanDoc.lastModifiedOn = Date.now();
        const result = await this.updateClientByKey(key, cleanDoc);
        this.loggingService.addOperationLog('bulk approve', null, {
          name: cleanDoc.name,
          data: approvedRecords,
        });
        return result;
      }

      case 'delete': {
        const deletedRecords = cleanDoc.data.filter((r) => r?.bulkDeleted);
        cleanDoc.data = cleanDoc.data
          .filter((r) => !r?.bulkDeleted)
          .map(({ bulkDeleted, ...rest }) => rest);
        const result =
          cleanDoc.data.length < 1
            ? await this.deleteClientByKey(key)
            : await this.updateClientByKey(key, {
                ...cleanDoc,
                lastModifiedOn: Date.now(),
              });
        this.loggingService.addOperationLog('bulk delete', null, {
          name: cleanDoc.name,
          data: deletedRecords,
        });
        return result;
      }

      default:
        cleanDoc.lastModifiedOn = Date.now();
        return this.updateClientByKey(key, cleanDoc);
    }
  }

  async createDataRecords(payload) {
    payload.name = this.commonService.formatToTitleCase(payload.name);

    if (payload.data.length == 1) {
      this.loggingService.addOperationLog('new', null, payload);
    } else {
      this.loggingService.addOperationLog('bulk new', null, payload);
    }

    const existingClient = await this.getClientByName(payload.name);

    if (existingClient) {
      existingClient.data.push(...payload.data);
      existingClient.lastModifiedOn = Date.now();
      return this.updateClientRecordByName(existingClient);
    } else {
      payload.lastModifiedOn = Date.now();
      return this.saveNewClient(payload);
    }
  }

  async handleRecordTransfer(payload, clientData) {
    const name = this.commonService.formatToTitleCase(payload.name);
    const index = payload.index;
    const key = payload.key;
    const renameAllRecords = payload.renameAllRecords;
    const updatedRecord = { ...payload };
    delete updatedRecord.name;
    delete updatedRecord.index;
    delete updatedRecord.key;
    delete updatedRecord.renameAllRecords;

    const allClients = await this.getAllClientsDataWithKeys();
    const existingEntry = allClients.find((c) => c.data?.name === name);

    if (existingEntry && existingEntry.key === key) {
      this.loggingService.addOperationLog(
        'edit',
        clientData,
        updatedRecord,
        index,
      );
      clientData.name = name;
      clientData.lastModifiedOn = Date.now();
      clientData.data[index] = updatedRecord;
      return this.updateClientByKey(key, clientData);
    }

    if (existingEntry) {
      this.loggingService.addOperationLog(
        'edit',
        clientData,
        updatedRecord,
        index,
      );
      existingEntry.data.lastModifiedOn = Date.now();
      if (renameAllRecords) {
        const movedRecords = [...clientData.data];
        movedRecords[index] = updatedRecord;
        const existingIds = new Set(
          existingEntry.data.data
            .map((r) => r?.id)
            .filter((id) => id !== undefined && id !== null),
        );
        existingEntry.data.data.push(
          ...movedRecords.filter(
            (r) => r?.id === undefined || r?.id === null || !existingIds.has(r.id),
          ),
        );
        await this.updateClientByKey(existingEntry.key, existingEntry.data);
        await this.deleteClientByKey(key);
        return { data: { data: [] } };
      } else {
        existingEntry.data.data.push(updatedRecord);
        await this.updateClientByKey(existingEntry.key, existingEntry.data);
        return this.deleteClientData(clientData, index, key, true);
      }
    }

    if (renameAllRecords) {
      this.loggingService.addOperationLog(
        'edit',
        clientData,
        updatedRecord,
        index,
      );
      clientData.name = name;
      clientData.lastModifiedOn = Date.now();
      clientData.data[index] = updatedRecord;
      return this.updateClientByKey(key, clientData);
    } else {
      const createPayload = {
        name,
        data: [updatedRecord],
      };
      await this.createDataRecords(createPayload);
      return this.deleteClientData(clientData, index, key, true);
    }
  }

  async saveClientRecord(payload, clientData) {
    const name = this.commonService.formatToTitleCase(payload.name);
    const index = payload.index;
    const key = payload.key;
    const updatedRecord = { ...payload };
    delete updatedRecord.name;
    delete updatedRecord.index;
    delete updatedRecord.key;

    this.loggingService.addOperationLog('edit', clientData, updatedRecord, index);

    clientData.name = name;
    clientData.lastModifiedOn = Date.now();
    clientData.data[index] = updatedRecord;
    return this.updateClientByKey(key, clientData);
  }

  async approveClientData(newData, oldData, index) {
    const { id: docKey, ...cleanDoc } = newData;
    cleanDoc.lastModifiedOn = Date.now();
    const saveOp = docKey
      ? this.updateClientByKey(docKey, cleanDoc)
      : this.updateClientRecordByName(cleanDoc);

    return saveOp.then(() => {
      this.loggingService.addOperationLog(
        'edit - approve',
        { name: cleanDoc.name, ...oldData },
        cleanDoc.data[index],
      );
    });
  }

  async deleteClientData(clientData, index, key, skipLog = false) {
    if (!skipLog) {
      this.loggingService.addOperationLog('delete', clientData, [], index);
    }
    clientData.data.splice(index, 1);
    if (clientData.data.length < 1) {
      if (key) {
        await this.deleteClientByKey(key);
      } else if (clientData.name) {
        await this.db.collection('clientsData').doc({ name: clientData.name }).delete();
      }
      return { data: { data: [] } };
    } else {
      clientData.lastModifiedOn = Date.now();
      return key
        ? this.updateClientByKey(key, clientData)
        : this.updateClientRecordByName(clientData);
    }
  }

  async saveBulkClients(clientsData, replaceStatus) {
    if (replaceStatus) {
      const result = await this.db.collection('clientsData').set(clientsData);
      this.loggingService.markAsModified();
      return result;
    } else {
      const promises = clientsData.map(async (client) => {
        const res = await this.getClientByName(client.name);

        if (res) {
          if (
            client.lastModifiedOn &&
            (!res.lastModifiedOn || client.lastModifiedOn > res.lastModifiedOn)
          ) {
            return this.updateClientRecordByName(client);
          }
          return res;
        } else {
          return this.saveNewClient(client);
        }
      });

      const result = await Promise.all(promises);
      this.loggingService.markAsModified();
      return result;
    }
  }

  async cleanClientsData() {
    try {
      let clients = await this.getAllClientsData();

      clients = clients
        .map((client) => ({
          ...client,
          data: (Array.isArray(client?.data) ? client.data : [])
            .filter(
              (record) =>
                record?.principal !== null &&
                record?.principal !== undefined &&
                record?.interest !== null &&
                record?.interest !== undefined &&
                Boolean(record?.startDate),
            )
            .map((record) =>
              this.commonService.replaceUndefinedWithNull({ ...record }),
            ),
          lastModifiedOn: client.lastModifiedOn || Date.now(),
        }))
        .filter((client) => client?.name && client.data?.length);

      await this.db.collection('clientsData').set(clients);
      this.loggingService.markAsModified();
    } catch (error) {
      console.error('Error cleaning clients data:', error);
    }
  }

  async loadSampleData(data) {
    const now = Date.now();
    const stamped = Array.isArray(data)
      ? data.map((client) => ({
          ...client,
          lastModifiedOn:
            client?.lastModifiedOn && client.lastModifiedOn <= now
              ? client.lastModifiedOn
              : now,
        }))
      : data;
    return this.db.collection('clientsData').set(stamped);
  }

  async cleanApprovedData() {
    const res = await this.getAllClientsData();
    const cleaned = res
      .map((client) => ({
        ...client,
        data: client.data?.filter((record) => !record?.closedOn),
        lastModifiedOn: Date.now(),
      }))
      .filter((client) => client?.name && client.data?.length);

    await this.db.collection('clientsData').set(cleaned);
    this.loggingService.markAsModified();
  }
}
