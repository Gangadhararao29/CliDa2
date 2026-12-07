export interface DeviceInfo {
  deviceId: string;
  os: string;
  osVersion: string;
  browser: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  userAgent: string;
}

export function getDeviceInfo(): DeviceInfo {
  const ua = navigator.userAgent;
  const isIPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;

  return {
    deviceId: getOrCreateDeviceId(),
    os: detectOS(ua, isIPadOS),
    osVersion: detectOSVersion(ua),
    browser: detectBrowser(ua),
    deviceType: detectDeviceType(ua, isIPadOS),
    userAgent: ua,
  };
}

function detectDeviceType(
  ua: string,
  isIPadOS: boolean,
): DeviceInfo['deviceType'] {
  if (isIPadOS || /iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Android/i.test(ua) && !/Mobi/i.test(ua)) return 'tablet';
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'mobile';
  return 'desktop';
}

function detectOS(ua: string, isIPadOS: boolean): string {
  if (isIPadOS || /iPhone|iPad|iPod/.test(ua)) return 'iOS'; // before macOS
  if (/Windows/.test(ua)) return 'Windows';
  if (/Android/.test(ua)) return 'Android'; // before Linux
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Unknown';
}

function detectOSVersion(ua: string): string {
  const match =
    ua.match(/(?:Windows NT|Android) ([\d.]+)/) ||
    ua.match(/(?:iPhone )?OS ([\d_]+) like Mac OS X/) ||
    ua.match(/Mac OS X ([\d_.]+)/);
  return match ? match[1].replace(/_/g, '.') : 'unknown';
}

function detectBrowser(ua: string): string {
  if (/EdgiOS|EdgA|Edg\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/SamsungBrowser\//.test(ua)) return 'Samsung Internet';
  if (/FxiOS|Firefox\//.test(ua)) return 'Firefox';
  if (/CriOS|Chrome\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Unknown';
}

function generateId(): string {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    if (typeof crypto.getRandomValues === 'function') {
      const b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

let memoryId: string | null = null; // fallback when storage is unavailable

function getOrCreateDeviceId(): string {
  const key = 'clida_device_id';
  try {
    let id = localStorage.getItem(key);
    if (!id) {
      id = generateId();
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return (memoryId ??= generateId());
  }
}
