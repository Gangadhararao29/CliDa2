import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { NotificationService } from './services/notification.service';
import { FirebaseService } from './services/firebase.service';
import { LocalStorageUtils, localStorConsts } from './shared/local-storage';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter, take } from 'rxjs';
import { ConsoleLogService } from './services/console-log.service';
import { AnalyticsTrackingService } from './analytics-tracking.service';
import { CommonService } from './services/common.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly colorSchemeMediaQuery = window.matchMedia(
    '(prefers-color-scheme: dark)',
  );
  private readonly handleSystemThemeChange = () => {
    const savedTheme = LocalStorageUtils.getStringItem(localStorConsts.theme);
    if (!savedTheme || savedTheme === 'auto') {
      this.commonService.applyTheme('auto');
      this.commonService.pageRefreshEmitter.next({ type: 'theme-change' });
    }
  };

  private deferredInitTimeout: ReturnType<typeof setTimeout> | null = null;
  private swCheckTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private alertController: AlertController,
    private notificationService: NotificationService,
    private firebaseService: FirebaseService,
    private swUpdate: SwUpdate,
    private consoleLogService: ConsoleLogService,
    private analyticsTrackingService: AnalyticsTrackingService,
    private commonService: CommonService,
  ) {}

  ngOnInit() {
    this.analyticsTrackingService.trackAppOpen();
    this.setAppTheme();
    this.checkForSwUpdates();

    // Defer everything else so it doesn't block the first render
    this.deferredInitTimeout = setTimeout(() => {
      this.deferredInitTimeout = null;
      this.consoleLogService.initialize();
      this.notificationService.initializeListeners();
      this.notificationService.initializeNotificationCheck();
      this.firebaseService.initializeAutoBackup();
    }, 2000);
  }

  ngOnDestroy() {
    if (this.deferredInitTimeout !== null) {
      clearTimeout(this.deferredInitTimeout);
      this.deferredInitTimeout = null;
    }
    if (this.swCheckTimeout !== null) {
      clearTimeout(this.swCheckTimeout);
      this.swCheckTimeout = null;
    }
    this.colorSchemeMediaQuery.removeEventListener(
      'change',
      this.handleSystemThemeChange,
    );
  }

  private setAppTheme() {
    const theme = LocalStorageUtils.getStringItem(localStorConsts.theme);
    if (theme != null && theme !== 'auto') {
      this.commonService.applyTheme(theme);
    } else {
      LocalStorageUtils.setStringItem(localStorConsts.theme, 'auto');
      this.commonService.applyTheme('auto');
    }
    this.colorSchemeMediaQuery.addEventListener(
      'change',
      this.handleSystemThemeChange,
    );
  }

  private checkForSwUpdates() {
    if (!this.swUpdate.isEnabled) return;

    this.swUpdate.versionUpdates
      .pipe(
        filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'),
        take(1), // ← KEY FIX: only respond to the first event, ignore duplicates
      )
      .subscribe(() => this.showUpdateAlert());

    // Slight delay so the subscription above is fully set up
    // before the active check can emit
    this.swCheckTimeout = setTimeout(() => {
      this.swCheckTimeout = null;
      this.swUpdate.checkForUpdate().catch(() => {});
    }, 100);
  }

  private async showUpdateAlert() {
    const alert = await this.alertController.create({
      header: 'Update available',
      message:
        'New update is available. Do you want to reload to get the latest updates and improvements?',
      cssClass: 'alertStyle',
      backdropDismiss: false,
      buttons: [
        {
          text: 'Reload',
          cssClass: 'bg-primary',
          handler: async () => {
            try {
              await this.swUpdate.activateUpdate();
            } finally {
              document.location.reload();
            }
          },
        },
        {
          text: 'Later',
          role: 'cancel',
        },
      ],
    });
    await alert.present();
  }
}
