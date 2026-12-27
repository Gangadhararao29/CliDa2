import {
  EnvironmentInjector,
  Injectable,
  Optional,
  runInInjectionContext,
} from '@angular/core';
import { Auth, User } from '@angular/fire/auth';
import {
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Firestore,
  doc,
  getDoc,
  writeBatch,
  deleteField,
} from '@angular/fire/firestore';
import { DataBaseService } from './data-base.service';
import { localStorConsts, LocalStorageUtils } from '../shared/local-storage';
import { CommonService } from './common.service';
import { LeaseService } from './lease.service';
import { AnalyticsTrackingService } from '../analytics-tracking.service';
import { AutoBackupSettings } from '../models/firebase.model';

@Injectable({
  providedIn: 'root',
})
export class FirebaseService {
  private currentUser: User | null = null;
  private authUnsubscribe: (() => void) | null = null;
  private isAutoBackupRunning = false;

  constructor(
    private auth: Auth,
    private firestore: Firestore,
    private dataBaseService: DataBaseService,
    private commonService: CommonService,
    private leaseService: LeaseService,
    private analyticsTrackingService: AnalyticsTrackingService,
    @Optional() private injector?: EnvironmentInjector,
  ) {}

  private runInContext<T>(fn: () => T): T {
    return this.injector ? runInInjectionContext(this.injector, fn) : fn();
  }

  onAuthStateChanged(callback: (user: User | null) => void) {
    return onAuthStateChanged(this.auth, callback);
  }

  async signInWithGoogle(): Promise<User | null> {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(this.auth, provider);
    this.analyticsTrackingService.trackUserLogin('Google');
    return result.user;
  }

  async signOutUser(): Promise<void> {
    await signOut(this.auth);
    this.analyticsTrackingService.trackUserLogout();
  }

  async loadCloudData(uid: string): Promise<any> {
    const db = this.firestore;

    const profileRef = this.runInContext(() => doc(db, uid, 'profile'));
    const clientsRef = this.runInContext(() => doc(db, uid, 'clients'));
    const leasesRef = this.runInContext(() => doc(db, uid, 'leases'));

    const [profileSnap, clientsSnap, leasesSnap] = await Promise.all([
      this.runInContext(() => getDoc(profileRef)),
      this.runInContext(() => getDoc(clientsRef)),
      this.runInContext(() => getDoc(leasesRef)),
    ]);

    let userPreferences = {};
    let logs = [];
    let calcLogs = [];

    if (profileSnap.exists()) {
      const data = profileSnap.data();
      userPreferences = data['userPreferences'] ?? {};
      logs = Array.isArray(data['logs']) ? data['logs'] : [];
      calcLogs = Array.isArray(data['calcLogs']) ? data['calcLogs'] : [];
    }

    const hasClientsDoc = clientsSnap.exists();
    const hasLeasesDoc = leasesSnap.exists();
    const clients = hasClientsDoc
      ? Object.values(clientsSnap.data() ?? {})
      : [];
    const leases = hasLeasesDoc
      ? Object.values(leasesSnap.data() ?? {})
      : [];

    return {
      clients,
      leases,
      hasClientsDoc,
      hasLeasesDoc,
      userPreferences,
      logs,
      calcLogs,
    };
  }

  async uploadToCloud(uid: string, payload: any): Promise<void> {
    const db = this.firestore;
    const batch = this.runInContext(() => writeBatch(db));

    //profile section (cap lists to satisfy firestore.rules limits)
    const profileRef = this.runInContext(() => doc(db, uid, 'profile'));
    const safeLogs = Array.isArray(payload.logs)
      ? payload.logs.slice(-2000)
      : null;
    const safeCalcLogs = Array.isArray(payload.calcLogs)
      ? payload.calcLogs.slice(-500)
      : null;

    batch.set(
      profileRef,
      {
        userPreferences: payload.userPreferences ?? {},
        logs: safeLogs,
        calcLogs: safeCalcLogs,
      },
      { merge: true },
    );

    //clients section
    const updatedClients = Array.isArray(payload.updatedClients)
      ? payload.updatedClients
      : [];
    const removedClients = Array.isArray(payload.removedClients)
      ? payload.removedClients
      : [];
    if (updatedClients.length > 0 || removedClients.length > 0) {
      const clientsRef = this.runInContext(() => doc(db, uid, 'clients'));
      const clientUpdates: Record<string, any> = {};

      updatedClients.forEach((client) => {
        if (!client?.name) return;
        clientUpdates[client.name] = client;
      });

      removedClients.forEach((client) => {
        if (!client?.name) return;
        clientUpdates[client.name] = this.runInContext(() => deleteField());
      });

      if (Object.keys(clientUpdates).length > 0) {
        batch.set(clientsRef, clientUpdates, { merge: true });
      }
    }

    //leases section
    const updatedLeases = Array.isArray(payload.updatedLeases)
      ? payload.updatedLeases
      : [];
    const removedLeases = Array.isArray(payload.removedLeases)
      ? payload.removedLeases
      : [];
    if (updatedLeases.length > 0 || removedLeases.length > 0) {
      const leasesRef = this.runInContext(() => doc(db, uid, 'leases'));
      const leaseUpdates: Record<string, any> = {};

      updatedLeases.forEach((lease) => {
        if (lease?.id === undefined || lease?.id === null) return;
        leaseUpdates[lease.id.toString()] = lease;
      });

      removedLeases.forEach((lease) => {
        if (lease?.id === undefined || lease?.id === null) return;
        leaseUpdates[lease.id.toString()] = this.runInContext(() => deleteField());
      });

      if (Object.keys(leaseUpdates).length > 0) {
        batch.set(leasesRef, leaseUpdates, { merge: true });
      }
    }

    await batch.commit();
  }

  async generateBackupResponse() {
    const clients = await this.dataBaseService.getAllClientsData();
    const settings = this.commonService.getUserPreferences();
    const leases = await this.leaseService.getLeaseClients();
    const backupData = {
      clients,
      leases,
      ...settings,
    };

    return backupData;
  }

  // Auto Backup Logic
  getAutoBackupSettings(): AutoBackupSettings {
    try {
      const raw = LocalStorageUtils.getStringItem(
        localStorConsts.autoBackupSettings,
      );
      if (raw) return JSON.parse(raw);
    } catch {}
    return { enabled: false, interval: 1 };
  }

  saveAutoBackupSettings(settings: AutoBackupSettings): void {
    LocalStorageUtils.setStringItem(
      localStorConsts.autoBackupSettings,
      JSON.stringify(settings),
    );
  }

  getLastBackupDate(): string | null {
    return LocalStorageUtils.getStringItem(localStorConsts.lastAutoBackup);
  }

  getNextBackupDate(): Date | null {
    const settings = this.getAutoBackupSettings();
    if (!settings.enabled) return null;
    const last = this.getLastBackupDate();
    const base = last ? new Date(last) : new Date();
    return this.addInterval(base, settings.interval);
  }

  private addInterval(date: Date, interval: number): Date {
    const d = new Date(date);
    if (interval === 30) {
      d.setMonth(d.getMonth() + 1);
    } else {
      d.setDate(d.getDate() + interval);
    }
    return d;
  }

  initializeAutoBackup(): void {
    console.log('[FirebaseService] Initializing auto backup...');
    if (this.authUnsubscribe) {
      this.authUnsubscribe();
      this.authUnsubscribe = null;
    }

    this.authUnsubscribe = onAuthStateChanged(this.auth, (user) => {
      this.currentUser = user;
      if (!user) return;

      const settings = this.getAutoBackupSettings();
      if (!settings.enabled) return;

      const lastBackupDate = this.getLastBackupDate();
      const nextBackupDate = this.getNextBackupDate();
      const isInvalidNext =
        !nextBackupDate || Number.isNaN(nextBackupDate.getTime());
      if (!lastBackupDate || isInvalidNext || new Date() > nextBackupDate) {
        console.log('[FirebaseService] Running auto backup...');
        void this.runAutoBackup();
      }
    });
  }

  private async runAutoBackup(): Promise<void> {
    if (!this.currentUser || this.isAutoBackupRunning) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    this.isAutoBackupRunning = true;
    try {
      const payload = await this.getModifiedData(true, this.currentUser.uid);
      if (
        payload.updatedClients.length === 0 &&
        payload.updatedLeases.length === 0
      ) {
        console.log('[FirebaseService] No updates found');
        const nowStr = new Date().toISOString();
        LocalStorageUtils.setStringItem(localStorConsts.lastAutoBackup, nowStr);
        LocalStorageUtils.setStringItem(localStorConsts.lastCloudSync, nowStr);
        return;
      }
      await this.uploadToCloud(this.currentUser.uid, payload);
      const nowStr = new Date().toISOString();
      LocalStorageUtils.setStringItem(localStorConsts.lastAutoBackup, nowStr);
      LocalStorageUtils.setStringItem(localStorConsts.lastCloudSync, nowStr);
      console.log('[FirebaseService] Auto backup completed successfully');
    } catch (err) {
      console.error('[FirebaseService] Auto backup failed:', err);
    } finally {
      this.isAutoBackupRunning = false;
    }
  }

  private areLegacyLeasesEqual(localLease: any, onlineLease: any): boolean {
    const normalize = (lease: any) => ({
      name: lease?.name ?? '',
      acres: lease?.acres ?? null,
      endDate: lease?.endDate ?? null,
      lastPaidYear: lease?.lastPaidYear ?? null,
      notes: lease?.notes ?? '',
      transactions: Array.isArray(lease?.transactions)
        ? lease.transactions
        : [],
      closedTrans: Array.isArray(lease?.closedTrans) ? lease.closedTrans : [],
    });

    return (
      JSON.stringify(normalize(localLease)) ===
      JSON.stringify(normalize(onlineLease))
    );
  }

  async getModifiedData(isSoftBackup: boolean, uid: string) {
    const payload: any = await this.generateBackupResponse();
    const localClients = payload.clients;
    const cloudData = await this.loadCloudData(uid);
    const onlineClients = cloudData.clients;
    const onlineLeases = cloudData.leases;

    payload.updatedClients = [];
    payload.removedClients = [];

    payload.updatedClients.push(
      ...localClients.filter((client) => {
        const onlineClient = onlineClients.find((c) => c.name === client.name);
        if (!onlineClient) return true;

        const localTs = Number(client.lastModifiedOn);
        const onlineTs = Number(onlineClient.lastModifiedOn);
        const hasLocalTs = Number.isFinite(localTs) && localTs > 0;
        const hasOnlineTs = Number.isFinite(onlineTs) && onlineTs > 0;

        if (hasLocalTs && hasOnlineTs) {
          return localTs > onlineTs;
        }
        if (hasLocalTs && !hasOnlineTs) {
          return true;
        }
        if (!hasLocalTs && hasOnlineTs) {
          // Preserve timestamped cloud record over legacy untimestamped local record.
          return false;
        }

        return (
          JSON.stringify(client.data ?? []) !==
          JSON.stringify(onlineClient.data ?? [])
        );
      }),
    );

    payload.updatedLeases = [];
    payload.removedLeases = [];

    payload.updatedLeases.push(
      ...payload.leases.filter((lease) => {
        const onlineLease = onlineLeases.find((l) => l.id == lease.id);
        if (!onlineLease) return true;

        const localTs = Number(lease.lastModifiedOn);
        const onlineTs = Number(onlineLease.lastModifiedOn);
        const hasLocalTs = Number.isFinite(localTs) && localTs > 0;
        const hasOnlineTs = Number.isFinite(onlineTs) && onlineTs > 0;

        if (hasLocalTs && hasOnlineTs) {
          return localTs > onlineTs;
        }
        if (hasLocalTs && !hasOnlineTs) {
          return true;
        }
        if (!hasLocalTs && hasOnlineTs) {
          // Preserve timestamped cloud record over legacy untimestamped local record.
          return false;
        }

        return !this.areLegacyLeasesEqual(lease, onlineLease);
      }),
    );

    if (!isSoftBackup) {
      payload.removedClients.push(
        ...onlineClients.filter((onlineClient) => {
          const localClient = localClients.find(
            (c) => c.name === onlineClient.name,
          );
          if (!localClient) return true;
          return false;
        }),
      );

      payload.removedLeases.push(
        ...onlineLeases.filter((onlineLease) => {
          const localLease = payload.leases.find((l) => l.id == onlineLease.id);
          if (!localLease) return true;
          return false;
        }),
      );
    }

    return payload;
  }
}
