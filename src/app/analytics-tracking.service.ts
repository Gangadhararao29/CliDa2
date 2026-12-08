import {
  EnvironmentInjector,
  Injectable,
  Optional,
  runInInjectionContext,
} from '@angular/core';
import { Analytics, logEvent } from '@angular/fire/analytics';

export type AnalyticsEventProperties = Record<string, string | number | boolean | undefined>;

@Injectable({
  providedIn: 'root',
})
export class AnalyticsTrackingService {
  constructor(
    private analytics: Analytics,
    @Optional() private injector?: EnvironmentInjector,
  ) {}

  trackAppOpen(): void {
    this.trackEvent('app_open', {
      platform: navigator.platform || 'unknown',
      app_version: '3',
      source: 'angular-ionic-app',
    });
  }

  trackUserLogin(loginMethod: string): void {
    this.trackEvent('login', {
      method: loginMethod,
    });
  }

  trackUserLogout(): void {
    this.trackEvent('logout', {
      result: 'success',
    });
  }

  trackFeatureUsage(featureName: string, properties: AnalyticsEventProperties = {}): void {
    this.trackEvent(featureName, properties);
  }

  private trackEvent(eventName: string, properties: AnalyticsEventProperties = {}): void {
    if (!this.analytics) return;

    const cleanProperties = Object.fromEntries(
      Object.entries(properties).filter(([, value]) => value !== undefined),
    ) as AnalyticsEventProperties;

    if (typeof (this.analytics as any).logEvent === 'function') {
      (this.analytics as any).logEvent(eventName, cleanProperties);
      return;
    }

    if (this.injector) {
      runInInjectionContext(this.injector, () => {
        logEvent(this.analytics, eventName, cleanProperties);
      });
      return;
    }

    logEvent(this.analytics, eventName, cleanProperties);
  }
}
