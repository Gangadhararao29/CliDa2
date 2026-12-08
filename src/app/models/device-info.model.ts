export interface DeviceInfo {
  deviceId: string;
  os: string;
  osVersion: string;
  browser: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  userAgent: string;
}
