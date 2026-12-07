import { AnalyticsTrackingService } from './analytics-tracking.service';

describe('AnalyticsTrackingService', () => {
  let analytics: {
    logEvent: jasmine.Spy;
    setUserProperties?: jasmine.Spy;
  };

  beforeEach(() => {
    analytics = {
      logEvent: jasmine.createSpy('logEvent'),
      setUserProperties: jasmine.createSpy('setUserProperties'),
    };
  });

  it('tracks app open events with platform metadata', () => {
    const service = new AnalyticsTrackingService(analytics as any);

    service.trackAppOpen();

    expect(analytics.logEvent).toHaveBeenCalledWith(
      'app_open',
      jasmine.objectContaining({
        platform: jasmine.any(String),
      }),
    );
  });

  it('tracks login events with provider name', () => {
    const service = new AnalyticsTrackingService(analytics as any);

    service.trackUserLogin('Google');

    expect(analytics.logEvent).toHaveBeenCalledWith(
      'login',
      jasmine.objectContaining({
        method: 'Google',
      }),
    );
  });
});
