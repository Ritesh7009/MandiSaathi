/**
 * Watchlist & Opt-In Price Alerts Service
 * Defaults are strictly empty (no auto-populated crops or mandis).
 * Preferences persist to PostgreSQL (/api/v1/watchlist) and mirror locally for UI responsiveness.
 */
import { api } from './apiClient';
import type { NotificationEvent, WatchlistState } from '../types';

export interface PriceAlertSetting {
  enabled: boolean;
  frequency: 'INSTANT_FILING' | 'DAILY_MORNING';
  percentageChangeThreshold: number;
  notificationPermission: 'default' | 'granted' | 'denied';
  preferredDistrict: string | null;
  lastNotifiedDate: string | null;
}

const STORAGE_KEY_CROPS = 'mandisaathi_saved_crops';
const STORAGE_KEY_MANDIS = 'mandisaathi_saved_mandis';
const STORAGE_KEY_ALERTS = 'mandisaathi_price_alerts';

function readJsonList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((v) => String(v || '').trim().toUpperCase()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function getBrowserNotificationPermission(): 'default' | 'granted' | 'denied' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  return Notification.permission;
}

export function getSavedCrops(): string[] {
  return readJsonList(STORAGE_KEY_CROPS);
}

export function getSavedMandis(): string[] {
  return readJsonList(STORAGE_KEY_MANDIS);
}

export function getPriceAlertSettings(): PriceAlertSetting {
  const browserPerm = getBrowserNotificationPermission();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ALERTS);
    if (!raw) {
      return {
        enabled: false,
        frequency: 'DAILY_MORNING',
        percentageChangeThreshold: 5,
        notificationPermission: browserPerm,
        preferredDistrict: null,
        lastNotifiedDate: null,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PriceAlertSetting>;
    const effectiveEnabled = Boolean(parsed.enabled) && browserPerm === 'granted';
    return {
      enabled: effectiveEnabled,
      frequency: parsed.frequency === 'INSTANT_FILING' ? 'INSTANT_FILING' : 'DAILY_MORNING',
      percentageChangeThreshold:
        typeof parsed.percentageChangeThreshold === 'number' && parsed.percentageChangeThreshold >= 1
          ? parsed.percentageChangeThreshold
          : 5,
      notificationPermission: browserPerm,
      preferredDistrict: parsed.preferredDistrict || null,
      lastNotifiedDate: parsed.lastNotifiedDate || null,
    };
  } catch {
    return {
      enabled: false,
      frequency: 'DAILY_MORNING',
      percentageChangeThreshold: 5,
      notificationPermission: browserPerm,
      preferredDistrict: null,
      lastNotifiedDate: null,
    };
  }
}

function mirrorToLocal(state: WatchlistState): void {
  try {
    localStorage.setItem(STORAGE_KEY_CROPS, JSON.stringify(state.savedCrops || []));
    localStorage.setItem(STORAGE_KEY_MANDIS, JSON.stringify(state.savedMandis || []));
    const current = getPriceAlertSettings();
    const browserPerm = getBrowserNotificationPermission();
    const next: PriceAlertSetting = {
      enabled: Boolean(state.alertsEnabled) && (state.notificationPermission === 'granted' || browserPerm === 'granted'),
      frequency: state.alertFrequency === 'INSTANT_FILING' ? 'INSTANT_FILING' : 'DAILY_MORNING',
      percentageChangeThreshold: state.percentageChangeThreshold || 5,
      notificationPermission: browserPerm === 'denied' ? 'denied' : state.notificationPermission || browserPerm,
      preferredDistrict: state.preferredDistrict || null,
      lastNotifiedDate: current.lastNotifiedDate,
    };
    localStorage.setItem(STORAGE_KEY_ALERTS, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('mandisaathi:watchlist_changed'));
    window.dispatchEvent(new CustomEvent('mandisaathi:alerts_changed', { detail: next }));
  } catch {
    // ignore storage failure
  }
}

function dispatchBrowserNotifications(events?: NotificationEvent[]): void {
  if (!events || events.length === 0) return;
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  for (const ev of events.slice(0, 3)) {
    try {
      new Notification(ev.title, {
        body: ev.body,
        icon: '/pwa-192x192.png',
        tag: `mandisaathi-alert-${ev.id}`,
      });
    } catch {
      // ignore if browser suppresses in-tab notification constructor
    }
  }
}

export async function syncWatchlistFromServer(): Promise<WatchlistState | null> {
  try {
    const remote = await api.getWatchlist();
    mirrorToLocal(remote);
    return remote;
  } catch {
    return null;
  }
}

async function persistToServer(partial: Partial<WatchlistState>): Promise<WatchlistState | null> {
  try {
    const saved = await api.saveWatchlist(partial);
    mirrorToLocal(saved);
    dispatchBrowserNotifications(saved.triggeredNotifications);
    return saved;
  } catch {
    return null;
  }
}

export function toggleSavedCrop(cropCode: string): string[] {
  const current = getSavedCrops();
  const upper = cropCode.trim().toUpperCase();
  if (!upper) return current;
  const next = current.includes(upper)
    ? current.filter((c) => c !== upper)
    : [...current, upper];
  try {
    localStorage.setItem(STORAGE_KEY_CROPS, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('mandisaathi:watchlist_changed'));
  } catch {
    // ignore
  }
  void persistToServer({ savedCrops: next });
  return next;
}

export function toggleSavedMandi(mandiCode: string): string[] {
  const current = getSavedMandis();
  const upper = mandiCode.trim().toUpperCase();
  if (!upper) return current;
  const next = current.includes(upper)
    ? current.filter((m) => m !== upper)
    : [...current, upper];
  try {
    localStorage.setItem(STORAGE_KEY_MANDIS, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('mandisaathi:watchlist_changed'));
  } catch {
    // ignore
  }
  void persistToServer({ savedMandis: next });
  return next;
}

export function isCropSaved(cropCode: string): boolean {
  if (!cropCode) return false;
  return getSavedCrops().includes(cropCode.trim().toUpperCase());
}

export function isMandiSaved(mandiCode: string): boolean {
  if (!mandiCode) return false;
  return getSavedMandis().includes(mandiCode.trim().toUpperCase());
}

export async function requestAndEnableAlerts(
  options?: { frequency?: 'INSTANT_FILING' | 'DAILY_MORNING'; percentageChangeThreshold?: number; preferredDistrict?: string | null },
): Promise<{ enabled: boolean; permission: 'default' | 'granted' | 'denied'; triggered: NotificationEvent[] }> {
  let perm: 'default' | 'granted' | 'denied' = getBrowserNotificationPermission();
  if (typeof window !== 'undefined' && 'Notification' in window && perm === 'default') {
    try {
      perm = await Notification.requestPermission();
    } catch {
      perm = 'denied';
    }
  }

  const enabled = perm === 'granted';
  const current = getPriceAlertSettings();
  const updated: PriceAlertSetting = {
    ...current,
    enabled,
    notificationPermission: perm,
    frequency: options?.frequency || current.frequency,
    percentageChangeThreshold: options?.percentageChangeThreshold ?? current.percentageChangeThreshold,
    preferredDistrict: options?.preferredDistrict !== undefined ? options.preferredDistrict : current.preferredDistrict,
    lastNotifiedDate: enabled ? new Date().toISOString().split('T')[0] ?? null : current.lastNotifiedDate,
  };

  try {
    localStorage.setItem(STORAGE_KEY_ALERTS, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('mandisaathi:alerts_changed', { detail: updated }));
  } catch {
    // ignore
  }

  const remote = await persistToServer({
    savedCrops: getSavedCrops(),
    savedMandis: getSavedMandis(),
    alertsEnabled: enabled,
    alertFrequency: updated.frequency,
    percentageChangeThreshold: updated.percentageChangeThreshold,
    preferredDistrict: updated.preferredDistrict,
    notificationPermission: perm,
  });

  return {
    enabled: Boolean(remote?.alertsEnabled && perm === 'granted'),
    permission: perm,
    triggered: remote?.triggeredNotifications || [],
  };
}

export async function updatePriceAlertSettings(
  settings: Partial<PriceAlertSetting>,
): Promise<PriceAlertSetting> {
  const current = getPriceAlertSettings();
  const perm = getBrowserNotificationPermission();
  const merged: PriceAlertSetting = {
    ...current,
    ...settings,
    notificationPermission: perm,
    enabled: Boolean(settings.enabled ?? current.enabled) && perm === 'granted',
  };

  try {
    localStorage.setItem(STORAGE_KEY_ALERTS, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent('mandisaathi:alerts_changed', { detail: merged }));
  } catch {
    // ignore
  }

  await persistToServer({
    alertsEnabled: merged.enabled,
    alertFrequency: merged.frequency,
    percentageChangeThreshold: merged.percentageChangeThreshold,
    preferredDistrict: merged.preferredDistrict,
    notificationPermission: perm,
  });

  return merged;
}

export async function unsubscribeFromAlerts(): Promise<PriceAlertSetting> {
  const current = getPriceAlertSettings();
  const updated: PriceAlertSetting = {
    ...current,
    enabled: false,
  };
  try {
    localStorage.setItem(STORAGE_KEY_ALERTS, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('mandisaathi:alerts_changed', { detail: updated }));
  } catch {
    // ignore
  }
  try {
    await api.unsubscribeWatchlistAlerts();
  } catch {
    // ignore offline unsubscribe
  }
  return updated;
}
