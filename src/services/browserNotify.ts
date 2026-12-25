const PREF_KEY = 'chatoau_browser_alerts_enabled';
const LEAD_KEY = 'chatoau_class_reminder_mins';
const FIRED_PREFIX = 'chatoau_fired_notifs_';
const READ_KEY = 'chatoau_read_notifs_v1';

export type BrowserAlertSupport = 'supported' | 'unsupported';
export type ReminderLeadMinutes = 10 | 15 | 30;

export function getBrowserAlertSupport(): BrowserAlertSupport {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return 'supported';
}

export function getBrowserPermission(): NotificationPermission | 'unsupported' {
  if (getBrowserAlertSupport() === 'unsupported') return 'unsupported';
  return Notification.permission;
}

export function isBrowserAlertsEnabled(): boolean {
  if (getBrowserPermission() !== 'granted') return false;
  try {
    return window.localStorage.getItem(PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setBrowserAlertsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
}

export function getClassReminderLead(): ReminderLeadMinutes {
  try {
    const raw = Number(window.localStorage.getItem(LEAD_KEY));
    if (raw === 10 || raw === 15 || raw === 30) return raw;
  } catch {
    // ignore
  }
  return 15;
}

export function setClassReminderLead(mins: ReminderLeadMinutes): void {
  try {
    window.localStorage.setItem(LEAD_KEY, String(mins));
  } catch {
    // ignore
  }
}

export async function requestBrowserAlertPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (getBrowserAlertSupport() === 'unsupported') return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      setBrowserAlertsEnabled(true);
    }
    return result;
  } catch {
    return Notification.permission;
  }
}

export async function showBrowserNotification(input: {
  title: string;
  body: string;
  tag: string;
}): Promise<boolean> {
  if (!isBrowserAlertsEnabled()) return false;

  const options: NotificationOptions = {
    body: input.body,
    tag: input.tag,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(input.title, options);
        return true;
      }
    }
    new Notification(input.title, options);
    return true;
  } catch {
    return false;
  }
}

function getTodayStorageKey(): string {
  const now = new Date();
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return `${FIRED_PREFIX}${ymd}`;
}

export function hasFiredToday(dedupeKey: string): boolean {
  try {
    const raw = window.localStorage.getItem(getTodayStorageKey());
    if (!raw) return false;
    const list = JSON.parse(raw) as string[];
    return Array.isArray(list) && list.includes(dedupeKey);
  } catch {
    return false;
  }
}

export function markFiredToday(dedupeKey: string): void {
  try {
    const key = getTodayStorageKey();
    const raw = window.localStorage.getItem(key);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(dedupeKey)) {
      list.push(dedupeKey);
      window.localStorage.setItem(key, JSON.stringify(list.slice(-80)));
    }
  } catch {
    // ignore
  }
}

export function loadReadNotifIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function saveReadNotifIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(READ_KEY, JSON.stringify([...ids].slice(-120)));
  } catch {
    // ignore
  }
}
