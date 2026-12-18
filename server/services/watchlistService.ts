import { desc, eq } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../../src/db/index.ts';
import {
  notificationEvents as notificationEventsTable,
  watchlists as watchlistsTable,
} from '../../src/db/schema.ts';
import type { PriceRecordDto } from '../types.ts';

export interface WatchlistStateDto {
  ownerKey: string;
  savedCrops: string[];
  savedMandis: string[];
  preferredDistrict: string | null;
  alertsEnabled: boolean;
  alertFrequency: string;
  percentageChangeThreshold: number;
  notificationPermission: 'default' | 'granted' | 'denied';
  lastNotifiedAt: string | null;
  updatedAt: string;
}

export interface NotificationEventDto {
  id: number;
  commodityCode: string;
  mandiCode: string;
  priceDate: string;
  modalPrice: number;
  previousPrice: number | null;
  changePercent: number | null;
  message: string;
  acknowledged: boolean;
  createdAt: string;
}

// Memory fallback when SQL_HOST is absent in offline unit tests
const memoryWatchlists = new Map<string, WatchlistStateDto>();
const memoryNotifications = new Map<string, NotificationEventDto[]>();
let nextNotifId = 1;

function emptyWatchlist(ownerKey: string): WatchlistStateDto {
  return {
    ownerKey,
    savedCrops: [],
    savedMandis: [],
    preferredDistrict: null,
    alertsEnabled: false,
    alertFrequency: 'DAILY_MORNING',
    percentageChangeThreshold: 5,
    notificationPermission: 'default',
    lastNotifiedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

export const watchlistService = {
  async getOrInit(ownerKey: string): Promise<WatchlistStateDto> {
    if (isDatabaseConfigured()) {
      const [found] = await db
        .select()
        .from(watchlistsTable)
        .where(eq(watchlistsTable.ownerKey, ownerKey))
        .limit(1);
      if (found) {
        return {
          ownerKey: found.ownerKey,
          savedCrops: Array.isArray(found.savedCrops) ? found.savedCrops : [],
          savedMandis: Array.isArray(found.savedMandis) ? found.savedMandis : [],
          preferredDistrict: found.preferredDistrict,
          alertsEnabled: found.alertsEnabled,
          alertFrequency: found.alertFrequency,
          percentageChangeThreshold: found.percentageChangeThreshold,
          notificationPermission: found.notificationPermission as WatchlistStateDto['notificationPermission'],
          lastNotifiedAt: found.lastNotifiedAt ? found.lastNotifiedAt.toISOString() : null,
          updatedAt: found.updatedAt.toISOString(),
        };
      }
      return emptyWatchlist(ownerKey);
    }

    return memoryWatchlists.get(ownerKey) || emptyWatchlist(ownerKey);
  },

  async save(
    ownerKey: string,
    patch: {
      userUid?: string | null;
      savedCrops?: string[];
      savedMandis?: string[];
      preferredDistrict?: string | null;
      alertsEnabled?: boolean;
      alertFrequency?: string;
      percentageChangeThreshold?: number;
      notificationPermission?: 'default' | 'granted' | 'denied';
    },
  ): Promise<WatchlistStateDto> {
    const current = await this.getOrInit(ownerKey);
    const savedCrops = patch.savedCrops
      ? Array.from(new Set(patch.savedCrops.map((c) => c.trim().toUpperCase()).filter(Boolean))).slice(0, 20)
      : current.savedCrops;
    const savedMandis = patch.savedMandis
      ? Array.from(new Set(patch.savedMandis.map((m) => m.trim().toUpperCase()).filter(Boolean))).slice(0, 20)
      : current.savedMandis;
    const preferredDistrict =
      patch.preferredDistrict !== undefined
        ? patch.preferredDistrict?.trim().slice(0, 80) || null
        : current.preferredDistrict;
    const notificationPermission = patch.notificationPermission ?? current.notificationPermission;
    // Do not allow alertsEnabled=true unless browser permission was explicitly granted
    const alertsEnabled =
      patch.alertsEnabled !== undefined
        ? Boolean(patch.alertsEnabled) && notificationPermission === 'granted'
        : current.alertsEnabled && notificationPermission === 'granted';

    const alertFrequency = patch.alertFrequency || current.alertFrequency;
    const percentageChangeThreshold =
      patch.percentageChangeThreshold !== undefined
        ? Math.max(1, Math.min(50, Math.round(Number(patch.percentageChangeThreshold) || 5)))
        : current.percentageChangeThreshold;

    if (isDatabaseConfigured()) {
      const [upserted] = await db
        .insert(watchlistsTable)
        .values({
          ownerKey,
          userUid: patch.userUid || null,
          savedCrops,
          savedMandis,
          preferredDistrict,
          alertsEnabled,
          alertFrequency,
          percentageChangeThreshold,
          notificationPermission,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: watchlistsTable.ownerKey,
          set: {
            ...(patch.userUid ? { userUid: patch.userUid } : {}),
            savedCrops,
            savedMandis,
            preferredDistrict,
            alertsEnabled,
            alertFrequency,
            percentageChangeThreshold,
            notificationPermission,
            updatedAt: new Date(),
          },
        })
        .returning();

      return {
        ownerKey: upserted!.ownerKey,
        savedCrops: upserted!.savedCrops,
        savedMandis: upserted!.savedMandis,
        preferredDistrict: upserted!.preferredDistrict,
        alertsEnabled: upserted!.alertsEnabled,
        alertFrequency: upserted!.alertFrequency,
        percentageChangeThreshold: upserted!.percentageChangeThreshold,
        notificationPermission: upserted!.notificationPermission as WatchlistStateDto['notificationPermission'],
        lastNotifiedAt: upserted!.lastNotifiedAt ? upserted!.lastNotifiedAt.toISOString() : null,
        updatedAt: upserted!.updatedAt.toISOString(),
      };
    }

    const updated: WatchlistStateDto = {
      ownerKey,
      savedCrops,
      savedMandis,
      preferredDistrict,
      alertsEnabled,
      alertFrequency,
      percentageChangeThreshold,
      notificationPermission,
      lastNotifiedAt: current.lastNotifiedAt,
      updatedAt: new Date().toISOString(),
    };
    memoryWatchlists.set(ownerKey, updated);
    return updated;
  },

  async unsubscribeAlerts(ownerKey: string): Promise<WatchlistStateDto> {
    return this.save(ownerKey, { alertsEnabled: false });
  },

  async listNotifications(ownerKey: string): Promise<NotificationEventDto[]> {
    if (isDatabaseConfigured()) {
      const [wl] = await db
        .select({ id: watchlistsTable.id })
        .from(watchlistsTable)
        .where(eq(watchlistsTable.ownerKey, ownerKey))
        .limit(1);
      if (!wl) return [];
      const rows = await db
        .select()
        .from(notificationEventsTable)
        .where(eq(notificationEventsTable.watchlistId, wl.id))
        .orderBy(desc(notificationEventsTable.createdAt))
        .limit(25);
      return rows.map((r) => ({
        id: r.id,
        commodityCode: r.commodityCode,
        mandiCode: r.mandiCode,
        priceDate: r.priceDate,
        modalPrice: r.modalPrice,
        previousPrice: r.previousPrice,
        changePercent: r.changePercent,
        message: r.message,
        acknowledged: r.acknowledged,
        createdAt: r.createdAt.toISOString(),
      }));
    }
    return memoryNotifications.get(ownerKey) || [];
  },

  async acknowledgeNotification(ownerKey: string, id: number): Promise<boolean> {
    if (isDatabaseConfigured()) {
      const [wl] = await db
        .select({ id: watchlistsTable.id })
        .from(watchlistsTable)
        .where(eq(watchlistsTable.ownerKey, ownerKey))
        .limit(1);
      if (!wl) return false;
      const updated = await db
        .update(notificationEventsTable)
        .set({ acknowledged: true })
        .where(eq(notificationEventsTable.id, id))
        .returning({ id: notificationEventsTable.id, watchlistId: notificationEventsTable.watchlistId });
      return updated.some((u) => u.watchlistId === wl.id);
    }

    const list = memoryNotifications.get(ownerKey) || [];
    const target = list.find((n) => n.id === id);
    if (!target) return false;
    target.acknowledged = true;
    return true;
  },

  async evaluatePriceAlerts(
    ownerKey: string,
    officialPrices: PriceRecordDto[],
  ): Promise<NotificationEventDto[]> {
    const wl = await this.getOrInit(ownerKey);
    if (!wl.alertsEnabled || wl.notificationPermission !== 'granted') return [];
    if (wl.savedCrops.length === 0 && wl.savedMandis.length === 0) return [];

    const existing = await this.listNotifications(ownerKey);
    const seenKeys = new Set(existing.map((e) => `${e.commodityCode}|${e.mandiCode}|${e.priceDate}`));

    const matches = officialPrices.filter((p) => {
      if (p.provenanceType === 'DEMO_REFERENCE') return false;
      const cropMatch = wl.savedCrops.length === 0 || wl.savedCrops.includes(p.commodityCode);
      const mandiMatch = wl.savedMandis.length === 0 || wl.savedMandis.includes(p.mandiCode);
      const distMatch =
        !wl.preferredDistrict || p.district.toLowerCase() === wl.preferredDistrict.toLowerCase();
      return cropMatch && (mandiMatch || (wl.savedMandis.length === 0 && distMatch));
    });

    const createdEvents: NotificationEventDto[] = [];
    for (const p of matches.slice(0, 5)) {
      const k = `${p.commodityCode}|${p.mandiCode}|${p.priceDate}`;
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);

      const message = `New ${p.provenanceType === 'OFFICIAL_INGESTION' ? 'Agmarknet' : 'verified'} filing for ${p.commodityNameEn} at ${p.mandiNameEn}: ₹${p.modalPrice}/${p.unit === 'KG' ? 'kg' : 'qtl'} (${p.priceDate}).`;

      if (isDatabaseConfigured()) {
        const [wlRow] = await db
          .select({ id: watchlistsTable.id })
          .from(watchlistsTable)
          .where(eq(watchlistsTable.ownerKey, ownerKey))
          .limit(1);
        if (wlRow) {
          const [inserted] = await db
            .insert(notificationEventsTable)
            .values({
              watchlistId: wlRow.id,
              commodityCode: p.commodityCode,
              mandiCode: p.mandiCode,
              priceDate: p.priceDate,
              modalPrice: p.modalPrice,
              previousPrice: null,
              changePercent: null,
              message,
              acknowledged: false,
            })
            .returning();
          if (inserted) {
            createdEvents.push({
              id: inserted.id,
              commodityCode: inserted.commodityCode,
              mandiCode: inserted.mandiCode,
              priceDate: inserted.priceDate,
              modalPrice: inserted.modalPrice,
              previousPrice: inserted.previousPrice,
              changePercent: inserted.changePercent,
              message: inserted.message,
              acknowledged: inserted.acknowledged,
              createdAt: inserted.createdAt.toISOString(),
            });
          }
        }
      } else {
        const evt: NotificationEventDto = {
          id: nextNotifId++,
          commodityCode: p.commodityCode,
          mandiCode: p.mandiCode,
          priceDate: p.priceDate,
          modalPrice: p.modalPrice,
          previousPrice: null,
          changePercent: null,
          message,
          acknowledged: false,
          createdAt: new Date().toISOString(),
        };
        const currentList = memoryNotifications.get(ownerKey) || [];
        currentList.unshift(evt);
        memoryNotifications.set(ownerKey, currentList);
        createdEvents.push(evt);
      }
    }

    return createdEvents;
  },
};
