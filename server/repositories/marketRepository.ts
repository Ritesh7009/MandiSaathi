import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../../src/db/index.ts';
import {
  commodities as commoditiesTable,
  cropVarieties as cropVarietiesTable,
  governmentSchemes as governmentSchemesTable,
  ingestionRuns as ingestionRunsTable,
  mandis as mandisTable,
  priceRecords as priceRecordsTable,
} from '../../src/db/schema.ts';
import { ENV } from '../config/env.ts';
import {
  AGMARKNET_PUBLIC_SOURCE_URL,
  fetchAgmarknetPage,
  validateAndNormalizeAgmarknetRow,
} from '../integrations/agmarknetClient.ts';
import {
  COMMODITIES,
  DEMO_REFERENCE_PRICES,
  GOVERNMENT_SCHEMES,
  MANDIS,
  type Commodity,
  type GovernmentScheme,
  type Mandi,
} from '../seedData.ts';
import type { IngestionRunDto, PriceRecordDto, ProvenanceType } from '../types.ts';

// In-memory store synchronized with PostgreSQL (serves unit tests cleanly when SQL_HOST is unset)
const memoryCommodities: Commodity[] = [...COMMODITIES];
const memoryMandis: Mandi[] = [...MANDIS];
const memorySchemes: GovernmentScheme[] = [...GOVERNMENT_SCHEMES];
const memoryPrices = new Map<string, PriceRecordDto>();
const memoryVarieties = new Map<string, Set<string>>();
const memoryIngestionRuns: IngestionRunDto[] = [];

const commodityByCode = new Map<string, Commodity>(memoryCommodities.map((c) => [c.code, c]));
const mandiByCode = new Map<string, Mandi>(memoryMandis.map((m) => [m.code, m]));

let nextDynamicPriceId = 1000;
let nextDynamicCommodityId = COMMODITIES.length + 1;
let nextDynamicMandiId = MANDIS.length + 1;
let nextIngestionRunId = 1;
let catalogSeedPromise: Promise<void> | null = null;
let catalogSeeded = false;
let activeSyncPromise: Promise<IngestionRunDto> | null = null;

function slotKey(r: { commodityCode: string; mandiCode: string; priceDate: string; variety: string }): string {
  return `${r.commodityCode}|${r.mandiCode}|${r.priceDate}|${r.variety.toLowerCase()}`;
}

export async function ensureCatalogSeeded(): Promise<void> {
  if (catalogSeeded || !isDatabaseConfigured()) return;
  if (catalogSeedPromise) return catalogSeedPromise;

  catalogSeedPromise = (async () => {
    try {
      for (const c of COMMODITIES) {
        await db
          .insert(commoditiesTable)
          .values({
            code: c.code,
            nameEn: c.nameEn,
            nameHi: c.nameHi,
            namePa: c.namePa,
            category: c.category,
            defaultUnit: c.defaultUnit,
            mspPrice: c.mspPrice,
            mspSeason: c.mspSeason,
          })
          .onConflictDoUpdate({
            target: commoditiesTable.code,
            set: {
              nameEn: c.nameEn,
              nameHi: c.nameHi,
              namePa: c.namePa,
              mspPrice: c.mspPrice,
              mspSeason: c.mspSeason,
            },
          });
      }

      for (const m of MANDIS) {
        await db
          .insert(mandisTable)
          .values({
            code: m.code,
            nameEn: m.nameEn,
            nameHi: m.nameHi,
            namePa: m.namePa,
            state: m.state,
            district: m.district,
            latitude: m.latitude,
            longitude: m.longitude,
            active: m.active,
          })
          .onConflictDoNothing({ target: mandisTable.code });
      }

      for (const s of GOVERNMENT_SCHEMES) {
        await db
          .insert(governmentSchemesTable)
          .values({
            code: s.code,
            nameEn: s.nameEn,
            nameHi: s.nameHi,
            namePa: s.namePa,
            category: s.category,
            descriptionEn: s.descriptionEn,
            descriptionHi: s.descriptionHi,
            descriptionPa: s.descriptionPa,
            eligibilityEn: s.eligibilityEn,
            eligibilityHi: s.eligibilityHi,
            eligibilityPa: s.eligibilityPa,
            documentsEn: s.documentsEn,
            documentsHi: s.documentsHi,
            documentsPa: s.documentsPa,
            applicationStepsEn: s.applicationStepsEn,
            applicationStepsHi: s.applicationStepsHi,
            applicationStepsPa: s.applicationStepsPa,
            officialUrl: s.officialUrl,
            verifiedDate: s.verifiedDate,
            active: s.active,
          })
          .onConflictDoNothing({ target: governmentSchemesTable.code });
      }

      catalogSeeded = true;
    } catch (err) {
      console.error('[MandiSaathi Repo] Database catalog seed error (falling back to runtime cache):', err);
    } finally {
      catalogSeedPromise = null;
    }
  })();

  return catalogSeedPromise;
}

function normalizeCommodityMatch(rawCommodity: string): Commodity {
  const cleaned = rawCommodity.trim();
  const upper = cleaned.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const lower = cleaned.toLowerCase();

  const aliasMap: Array<[string[], string]> = [
    [['wheat', 'gehun', 'kanak'], 'WHEAT'],
    [['paddy', 'dhan', 'rice'], 'PADDY'],
    [['onion', 'pyaz', 'kanda'], 'ONION'],
    [['potato', 'aloo'], 'POTATO'],
    [['tomato', 'tamatar'], 'TOMATO'],
    [['mustard', 'sarson', 'raya', 'rai'], 'MUSTARD'],
    [['cumin', 'jeera'], 'CUMIN'],
    [['cotton', 'kapas', 'narma'], 'COTTON'],
    [['soyabean', 'soybean', 'soya'], 'SOYBEAN'],
    [['chana', 'bengal gram', 'gram', 'chickpea'], 'CHANA'],
    [['groundnut', 'peanut', 'mungfali'], 'GROUNDNUT'],
    [['turmeric', 'haldi'], 'TURMERIC'],
    [['chilli', 'chillies', 'red chilli', 'mirch'], 'CHILLI'],
    [['coriander', 'dhania'], 'CORIANDER'],
    [['maize', 'corn', 'makka'], 'MAIZE'],
    [['bajra', 'pearl millet'], 'BAJRA'],
    [['jowar', 'sorghum'], 'JOWAR'],
    [['ragi', 'finger millet'], 'RAGI'],
    [['arhar', 'tur', 'pigeon pea'], 'TUR'],
    [['moong', 'green gram'], 'MOONG'],
    [['urad', 'black gram'], 'URAD'],
    [['masur', 'lentil'], 'MASUR'],
    [['garlic', 'lahsun'], 'GARLIC'],
    [['ginger', 'adrak'], 'GINGER'],
    [['apple', 'seb'], 'APPLE'],
    [['banana', 'kela'], 'BANANA'],
    [['mango', 'aam'], 'MANGO'],
    [['coconut', 'copra'], 'COCONUT'],
    [['brinjal', 'eggplant'], 'BRINJAL'],
    [['cauliflower', 'gobhi'], 'CAULIFLOWER'],
    [['okra', 'bhindi', 'ladies finger'], 'OKRA'],
  ];

  for (const [terms, code] of aliasMap) {
    if (terms.some((t) => lower === t || lower.includes(t))) {
      const existing = commodityByCode.get(code);
      if (existing) return existing;
    }
  }

  const direct = commodityByCode.get(upper);
  if (direct) return direct;

  const created: Commodity = {
    id: nextDynamicCommodityId++,
    code: upper.slice(0, 40) || `CROP_${nextDynamicCommodityId}`,
    nameEn: cleaned,
    nameHi: cleaned,
    namePa: cleaned,
    category: 'AGMARKNET',
    defaultUnit: 'QUINTAL',
    mspPrice: null,
    mspSeason: null,
  };
  memoryCommodities.push(created);
  commodityByCode.set(created.code, created);
  return created;
}

function normalizeMandiMatch(market: string, district: string, state: string): Mandi {
  const mLower = market.trim().toLowerCase();
  const sLower = state.trim().toLowerCase();

  for (const m of memoryMandis) {
    if (m.state.toLowerCase() !== sLower) continue;
    const enLower = m.nameEn.toLowerCase();
    const distLower = m.district.toLowerCase();
    if (
      enLower === mLower ||
      enLower.includes(mLower) ||
      mLower.includes(enLower.replace(/\s+(apmc|mandi|yard|market).*$/i, '').trim()) ||
      (distLower === mLower && enLower.includes(distLower))
    ) {
      return m;
    }
  }

  const codeBase = `${market}_${state.slice(0, 2)}`
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 36);
  const code = codeBase || `APMC_${nextDynamicMandiId}`;

  const existing = mandiByCode.get(code);
  if (existing) return existing;

  const created: Mandi = {
    id: nextDynamicMandiId++,
    code,
    nameEn: market.trim(),
    nameHi: market.trim(),
    namePa: market.trim(),
    state: state.trim(),
    district: district.trim() || market.trim(),
    latitude: null,
    longitude: null,
    active: true,
  };
  memoryMandis.push(created);
  mandiByCode.set(created.code, created);
  return created;
}

export const marketRepository = {
  async listCommodities(category?: string): Promise<Commodity[]> {
    await ensureCatalogSeeded();
    if (isDatabaseConfigured()) {
      try {
        const rows = category
          ? await db.select().from(commoditiesTable).where(eq(commoditiesTable.category, category.toUpperCase()))
          : await db.select().from(commoditiesTable);
        if (rows.length > 0) {
          return rows.sort((a, b) => a.id - b.id);
        }
      } catch (err) {
        console.error('[Repo] listCommodities DB error:', err);
      }
    }
    const cat = category?.trim().toUpperCase();
    return cat ? memoryCommodities.filter((c) => c.category.toUpperCase() === cat) : [...memoryCommodities];
  },

  async getCommodityByCode(code: string): Promise<Commodity | null> {
    const upper = code.trim().toUpperCase();
    if (isDatabaseConfigured()) {
      try {
        const [found] = await db.select().from(commoditiesTable).where(eq(commoditiesTable.code, upper)).limit(1);
        if (found) return found;
      } catch {
        // Fallback to memory catalog
      }
    }
    return commodityByCode.get(upper) || null;
  },

  async listMandis(state?: string, search?: string): Promise<Mandi[]> {
    await ensureCatalogSeeded();
    let list: Mandi[] = [];
    if (isDatabaseConfigured()) {
      try {
        list = await db.select().from(mandisTable).where(eq(mandisTable.active, true));
      } catch (err) {
        console.error('[Repo] listMandis DB error:', err);
      }
    }
    if (list.length === 0) {
      list = [...memoryMandis];
    }
    if (state) {
      const s = state.trim().toLowerCase();
      list = list.filter((m) => m.state.toLowerCase() === s);
    }
    if (search) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (m) =>
          m.nameEn.toLowerCase().includes(q) ||
          m.nameHi.toLowerCase().includes(q) ||
          (m.namePa && m.namePa.toLowerCase().includes(q)) ||
          m.district.toLowerCase().includes(q) ||
          m.state.toLowerCase().includes(q) ||
          m.code.toLowerCase().includes(q),
      );
    }
    return list.sort((a, b) => a.id - b.id);
  },

  async getMandiByCode(code: string): Promise<Mandi | null> {
    const upper = code.trim().toUpperCase();
    if (isDatabaseConfigured()) {
      try {
        const [found] = await db.select().from(mandisTable).where(eq(mandisTable.code, upper)).limit(1);
        if (found) return found;
      } catch {
        // Fallback
      }
    }
    return mandiByCode.get(upper) || null;
  },

  async listSchemes(category?: string, search?: string): Promise<GovernmentScheme[]> {
    await ensureCatalogSeeded();
    let list: GovernmentScheme[] = [];
    if (isDatabaseConfigured()) {
      try {
        list = await db.select().from(governmentSchemesTable).where(eq(governmentSchemesTable.active, true));
      } catch (err) {
        console.error('[Repo] listSchemes DB error:', err);
      }
    }
    if (list.length === 0) {
      list = memorySchemes.filter((s) => s.active);
    }
    if (category) {
      const cat = category.trim().toUpperCase();
      list = list.filter((s) => s.category.toUpperCase() === cat);
    }
    if (search) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.nameEn.toLowerCase().includes(q) ||
          s.nameHi.toLowerCase().includes(q) ||
          (s.namePa && s.namePa.toLowerCase().includes(q)) ||
          s.descriptionEn.toLowerCase().includes(q) ||
          s.descriptionHi.toLowerCase().includes(q),
      );
    }
    return list.sort((a, b) => a.id - b.id);
  },

  async getSchemeByCode(code: string): Promise<GovernmentScheme | null> {
    const upper = code.trim().toUpperCase();
    if (isDatabaseConfigured()) {
      try {
        const [found] = await db
          .select()
          .from(governmentSchemesTable)
          .where(eq(governmentSchemesTable.code, upper))
          .limit(1);
        if (found) return found;
      } catch {
        // Fallback
      }
    }
    return memorySchemes.find((s) => s.code === upper) || null;
  },

  async upsertOfficialPriceRecords(records: PriceRecordDto[]): Promise<{ inserted: number; updated: number }> {
    let inserted = 0;
    let updated = 0;

    for (const r of records) {
      const key = slotKey(r);
      const existed = memoryPrices.has(key);
      memoryPrices.set(key, r);
      if (existed) updated++;
      else inserted++;

      if (!memoryVarieties.has(r.commodityCode)) {
        memoryVarieties.set(r.commodityCode, new Set());
      }
      memoryVarieties.get(r.commodityCode)!.add(r.variety);
    }

    if (isDatabaseConfigured() && records.length > 0) {
      try {
        await ensureCatalogSeeded();
        await db.transaction(async (tx) => {
          for (const r of records) {
            await tx
              .insert(commoditiesTable)
              .values({
                code: r.commodityCode,
                nameEn: r.commodityNameEn,
                nameHi: r.commodityNameHi,
                namePa: r.commodityNamePa,
                category: commodityByCode.get(r.commodityCode)?.category || 'AGMARKNET',
                defaultUnit: r.unit,
              })
              .onConflictDoNothing({ target: commoditiesTable.code });

            await tx
              .insert(mandisTable)
              .values({
                code: r.mandiCode,
                nameEn: r.mandiNameEn,
                nameHi: r.mandiNameHi,
                namePa: r.mandiNamePa,
                state: r.state,
                district: r.district,
                active: true,
              })
              .onConflictDoNothing({ target: mandisTable.code });

            await tx
              .insert(cropVarietiesTable)
              .values({
                commodityCode: r.commodityCode,
                name: r.variety,
                source: 'AGMARKNET',
              })
              .onConflictDoNothing();

            await tx
              .insert(priceRecordsTable)
              .values({
                commodityCode: r.commodityCode,
                mandiCode: r.mandiCode,
                state: r.state,
                district: r.district,
                minPrice: r.minPrice,
                maxPrice: r.maxPrice,
                modalPrice: r.modalPrice,
                priceDate: r.priceDate,
                arrivalQuantity: r.arrivalQuantity,
                unit: r.unit,
                variety: r.variety,
                dataSource: r.dataSource,
                sourceUrl: r.sourceUrl,
                provenanceType: r.provenanceType,
                verified: r.verified,
              })
              .onConflictDoUpdate({
                target: [
                  priceRecordsTable.commodityCode,
                  priceRecordsTable.mandiCode,
                  priceRecordsTable.priceDate,
                  priceRecordsTable.variety,
                ],
                set: {
                  minPrice: r.minPrice,
                  maxPrice: r.maxPrice,
                  modalPrice: r.modalPrice,
                  arrivalQuantity: r.arrivalQuantity,
                  unit: r.unit,
                  dataSource: r.dataSource,
                  sourceUrl: r.sourceUrl,
                  provenanceType: r.provenanceType,
                  verified: r.verified,
                  ingestedAt: new Date(),
                },
              });
          }
        });
      } catch (err) {
        console.error('[Repo] upsertOfficialPriceRecords DB error:', err);
      }
    }

    return { inserted, updated };
  },

  async listPrices(filters?: {
    commodityCode?: string;
    mandiCode?: string;
    state?: string;
    district?: string;
    variety?: string;
    unit?: string;
    priceDate?: string;
    provenanceType?: ProvenanceType | '';
    includeDemo?: boolean;
    search?: string;
  }): Promise<PriceRecordDto[]> {
    const allowedProvenances: ProvenanceType[] =
      filters?.provenanceType === 'DEMO_REFERENCE'
        ? ['DEMO_REFERENCE']
        : filters?.provenanceType === 'OFFICIAL_INGESTION'
        ? ['OFFICIAL_INGESTION']
        : filters?.provenanceType === 'HISTORICAL_VERIFIED'
        ? ['HISTORICAL_VERIFIED']
        : filters?.includeDemo
        ? ['OFFICIAL_INGESTION', 'HISTORICAL_VERIFIED', 'DEMO_REFERENCE']
        : ['OFFICIAL_INGESTION', 'HISTORICAL_VERIFIED'];

    let rows: PriceRecordDto[] = [];

    if (isDatabaseConfigured()) {
      try {
        await ensureCatalogSeeded();
        const conditions = [inArray(priceRecordsTable.provenanceType, allowedProvenances)];
        if (filters?.commodityCode) {
          conditions.push(eq(priceRecordsTable.commodityCode, filters.commodityCode.trim().toUpperCase()));
        }
        if (filters?.mandiCode) {
          conditions.push(eq(priceRecordsTable.mandiCode, filters.mandiCode.trim().toUpperCase()));
        }
        if (filters?.priceDate) {
          conditions.push(eq(priceRecordsTable.priceDate, filters.priceDate.trim()));
        }
        if (filters?.unit) {
          conditions.push(eq(priceRecordsTable.unit, filters.unit.trim().toUpperCase()));
        }

        const dbRows = await db
          .select({
            id: priceRecordsTable.id,
            commodityCode: priceRecordsTable.commodityCode,
            commodityNameEn: commoditiesTable.nameEn,
            commodityNameHi: commoditiesTable.nameHi,
            commodityNamePa: commoditiesTable.namePa,
            mandiCode: priceRecordsTable.mandiCode,
            mandiNameEn: mandisTable.nameEn,
            mandiNameHi: mandisTable.nameHi,
            mandiNamePa: mandisTable.namePa,
            state: priceRecordsTable.state,
            district: priceRecordsTable.district,
            minPrice: priceRecordsTable.minPrice,
            maxPrice: priceRecordsTable.maxPrice,
            modalPrice: priceRecordsTable.modalPrice,
            priceDate: priceRecordsTable.priceDate,
            arrivalQuantity: priceRecordsTable.arrivalQuantity,
            unit: priceRecordsTable.unit,
            variety: priceRecordsTable.variety,
            dataSource: priceRecordsTable.dataSource,
            sourceUrl: priceRecordsTable.sourceUrl,
            provenanceType: priceRecordsTable.provenanceType,
            verified: priceRecordsTable.verified,
            ingestedAt: priceRecordsTable.ingestedAt,
          })
          .from(priceRecordsTable)
          .innerJoin(commoditiesTable, eq(priceRecordsTable.commodityCode, commoditiesTable.code))
          .innerJoin(mandisTable, eq(priceRecordsTable.mandiCode, mandisTable.code))
          .where(and(...conditions))
          .orderBy(desc(priceRecordsTable.priceDate), desc(priceRecordsTable.id));

        rows = dbRows.map((r) => ({
          ...r,
          provenanceType: r.provenanceType as ProvenanceType,
          ingestedAt: r.ingestedAt.toISOString(),
        }));
      } catch (err) {
        console.error('[Repo] listPrices DB error:', err);
      }
    }

    // Merge memory cache entries (used in unit tests or when DB was unavailable during ingestion)
    if (rows.length === 0) {
      rows = Array.from(memoryPrices.values()).filter((r) =>
        allowedProvenances.includes(r.provenanceType),
      );
    }

    if (allowedProvenances.includes('DEMO_REFERENCE') && (filters?.provenanceType === 'DEMO_REFERENCE' || filters?.includeDemo)) {
      const demoDtos: PriceRecordDto[] = DEMO_REFERENCE_PRICES.map((d) => {
        const c = commodityByCode.get(d.commodityCode);
        const m = mandiByCode.get(d.mandiCode);
        return {
          ...d,
          commodityNameEn: c?.nameEn || d.commodityCode,
          commodityNameHi: c?.nameHi || d.commodityCode,
          commodityNamePa: c?.namePa || d.commodityCode,
          mandiNameEn: m?.nameEn || d.mandiCode,
          mandiNameHi: m?.nameHi || d.mandiCode,
          mandiNamePa: m?.namePa || d.mandiCode,
          state: m?.state || '',
          district: m?.district || '',
        };
      });
      rows = [...rows, ...demoDtos];
    }

    // Apply client-compatible case-insensitive filters cleanly
    if (filters?.commodityCode) {
      const c = filters.commodityCode.trim().toUpperCase();
      rows = rows.filter((r) => r.commodityCode === c);
    }
    if (filters?.mandiCode) {
      const m = filters.mandiCode.trim().toUpperCase();
      rows = rows.filter((r) => r.mandiCode === m);
    }
    if (filters?.state) {
      const s = filters.state.trim().toLowerCase();
      rows = rows.filter((r) => r.state.toLowerCase() === s);
    }
    if (filters?.district) {
      const d = filters.district.trim().toLowerCase();
      rows = rows.filter((r) => r.district.toLowerCase() === d);
    }
    if (filters?.variety) {
      const v = filters.variety.trim().toLowerCase();
      rows = rows.filter((r) => r.variety.toLowerCase() === v);
    }
    if (filters?.unit) {
      const u = filters.unit.trim().toUpperCase();
      rows = rows.filter((r) => r.unit.toUpperCase() === u);
    }
    if (filters?.priceDate) {
      rows = rows.filter((r) => r.priceDate === filters.priceDate);
    }
    if (filters?.search) {
      const q = filters.search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          r.commodityNameEn.toLowerCase().includes(q) ||
          r.commodityNameHi.toLowerCase().includes(q) ||
          r.mandiNameEn.toLowerCase().includes(q) ||
          r.district.toLowerCase().includes(q) ||
          r.state.toLowerCase().includes(q) ||
          r.variety.toLowerCase().includes(q),
      );
    }

    return rows.sort((a, b) => b.priceDate.localeCompare(a.priceDate) || b.id - a.id);
  },

  async listVarieties(commodityCode: string): Promise<string[]> {
    const code = commodityCode.trim().toUpperCase();
    const prices = await this.listPrices({ commodityCode: code });
    return Array.from(new Set(prices.map((p) => p.variety))).sort();
  },

  async recordIngestionRun(run: Omit<IngestionRunDto, 'id'>): Promise<IngestionRunDto> {
    if (isDatabaseConfigured()) {
      try {
        const [inserted] = await db
          .insert(ingestionRunsTable)
          .values({
            startedAt: new Date(run.startedAt),
            completedAt: run.completedAt ? new Date(run.completedAt) : new Date(),
            status: run.status,
            totalFetched: run.totalFetched,
            insertedCount: run.insertedCount,
            updatedCount: run.updatedCount,
            skippedCount: run.skippedCount,
            message: run.message,
            errorDetails: run.errorDetails,
            triggeredBy: run.triggeredBy,
            sourceUrl: run.sourceUrl,
          })
          .returning();
        if (inserted) {
          const dto: IngestionRunDto = {
            id: inserted.id,
            startedAt: inserted.startedAt.toISOString(),
            completedAt: inserted.completedAt ? inserted.completedAt.toISOString() : null,
            status: inserted.status as IngestionRunDto['status'],
            totalFetched: inserted.totalFetched,
            insertedCount: inserted.insertedCount,
            updatedCount: inserted.updatedCount,
            skippedCount: inserted.skippedCount,
            message: inserted.message,
            errorDetails: inserted.errorDetails,
            triggeredBy: inserted.triggeredBy,
            sourceUrl: inserted.sourceUrl,
          };
          memoryIngestionRuns.unshift(dto);
          return dto;
        }
      } catch (err) {
        console.error('[Repo] recordIngestionRun DB error:', err);
      }
    }

    const dto: IngestionRunDto = {
      id: nextIngestionRunId++,
      ...run,
    };
    memoryIngestionRuns.unshift(dto);
    if (memoryIngestionRuns.length > 50) memoryIngestionRuns.pop();
    return dto;
  },

  async listIngestionRuns(limit = 10): Promise<IngestionRunDto[]> {
    if (isDatabaseConfigured()) {
      try {
        const rows = await db
          .select()
          .from(ingestionRunsTable)
          .orderBy(desc(ingestionRunsTable.id))
          .limit(limit);
        return rows.map((r) => ({
          id: r.id,
          startedAt: r.startedAt.toISOString(),
          completedAt: r.completedAt ? r.completedAt.toISOString() : null,
          status: r.status as IngestionRunDto['status'],
          totalFetched: r.totalFetched,
          insertedCount: r.insertedCount,
          updatedCount: r.updatedCount,
          skippedCount: r.skippedCount,
          message: r.message,
          errorDetails: r.errorDetails,
          triggeredBy: r.triggeredBy,
          sourceUrl: r.sourceUrl,
        }));
      } catch (err) {
        console.error('[Repo] listIngestionRuns DB error:', err);
      }
    }
    return memoryIngestionRuns.slice(0, limit);
  },

  async getLatestSuccessfulSyncAt(): Promise<string | null> {
    if (isDatabaseConfigured()) {
      try {
        const [row] = await db
          .select({ completedAt: ingestionRunsTable.completedAt })
          .from(ingestionRunsTable)
          .where(inArray(ingestionRunsTable.status, ['SUCCESS', 'PARTIAL_SUCCESS']))
          .orderBy(desc(ingestionRunsTable.id))
          .limit(1);
        if (row?.completedAt) return row.completedAt.toISOString();
      } catch {
        // Fallback
      }
    }
    const found = memoryIngestionRuns.find((r) => r.status === 'SUCCESS' || r.status === 'PARTIAL_SUCCESS');
    return found?.completedAt || null;
  },

  async countOfficialFilings(): Promise<number> {
    if (isDatabaseConfigured()) {
      try {
        const [row] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(priceRecordsTable)
          .where(inArray(priceRecordsTable.provenanceType, ['OFFICIAL_INGESTION', 'HISTORICAL_VERIFIED']));
        if (row) return Number(row.count || 0);
      } catch {
        // Fallback
      }
    }
    return Array.from(memoryPrices.values()).filter((p) => p.provenanceType !== 'DEMO_REFERENCE').length;
  },

  async syncFromAgmarknet(triggeredBy: string): Promise<IngestionRunDto> {
    if (activeSyncPromise) return activeSyncPromise;

    activeSyncPromise = (async () => {
      const startedAt = new Date().toISOString();
      const apiKey = ENV.DATA_GOV_IN_API_KEY;
      if (!apiKey) {
        return await this.recordIngestionRun({
          startedAt,
          completedAt: new Date().toISOString(),
          status: 'FAILED',
          totalFetched: 0,
          insertedCount: 0,
          updatedCount: 0,
          skippedCount: 0,
          message: 'DATA_GOV_IN_API_KEY is not configured. Official Agmarknet live synchronization is unavailable.',
          errorDetails: 'MISSING_DATA_GOV_IN_API_KEY',
          triggeredBy,
          sourceUrl: AGMARKNET_PUBLIC_SOURCE_URL,
        });
      }

      const maxPages = Math.max(1, Math.min(5, Number(process.env.AGMARKNET_SYNC_PAGES || 3)));
      const pageSize = 100;
      let totalFetched = 0;
      let skippedCount = 0;
      const validDtos: PriceRecordDto[] = [];
      let partialError: string | null = null;

      try {
        for (let page = 0; page < maxPages; page++) {
          const offset = page * pageSize;
          const { records, total } = await fetchAgmarknetPage(apiKey, pageSize, offset);
          if (records.length === 0) break;
          totalFetched += records.length;

          for (const raw of records) {
            const validated = validateAndNormalizeAgmarknetRow(raw);
            if (!validated.ok) {
              skippedCount++;
              continue;
            }
            const norm = validated.record;
            const commodity = normalizeCommodityMatch(norm.commodityRaw);
            const mandi = normalizeMandiMatch(norm.market, norm.district, norm.state);

            validDtos.push({
              id: nextDynamicPriceId++,
              commodityCode: commodity.code,
              commodityNameEn: commodity.nameEn,
              commodityNameHi: commodity.nameHi,
              commodityNamePa: commodity.namePa,
              mandiCode: mandi.code,
              mandiNameEn: mandi.nameEn,
              mandiNameHi: mandi.nameHi,
              mandiNamePa: mandi.namePa,
              state: mandi.state,
              district: mandi.district,
              minPrice: norm.minPrice,
              maxPrice: norm.maxPrice,
              modalPrice: norm.modalPrice,
              priceDate: norm.priceDate,
              arrivalQuantity: norm.arrivalQuantity,
              unit: norm.unit,
              dataSource: 'Agmarknet / data.gov.in',
              sourceUrl: norm.sourceUrl,
              variety: norm.variety,
              provenanceType: 'OFFICIAL_INGESTION',
              verified: true,
              ingestedAt: new Date().toISOString(),
            });
          }

          if (offset + records.length >= total) break;
        }
      } catch (err) {
        partialError = err instanceof Error ? err.message : 'Upstream fetch failed';
      }

      const deduped = new Map<string, PriceRecordDto>();
      for (const r of validDtos) {
        deduped.set(slotKey(r), r);
      }
      const uniqueDtos = Array.from(deduped.values());

      if (uniqueDtos.length === 0) {
        return await this.recordIngestionRun({
          startedAt,
          completedAt: new Date().toISOString(),
          status: 'FAILED',
          totalFetched,
          insertedCount: 0,
          updatedCount: 0,
          skippedCount,
          message: partialError
            ? `Agmarknet sync failed (${partialError}).`
            : 'Agmarknet returned zero valid records for ingestion.',
          errorDetails: partialError || 'NO_VALID_RECORDS',
          triggeredBy,
          sourceUrl: AGMARKNET_PUBLIC_SOURCE_URL,
        });
      }

      const { inserted, updated } = await this.upsertOfficialPriceRecords(uniqueDtos);
      const status = partialError || skippedCount > 0 ? 'PARTIAL_SUCCESS' : 'SUCCESS';
      const message =
        status === 'SUCCESS'
          ? `Synchronized ${uniqueDtos.length} verified Agmarknet auction records.`
          : `Synchronized ${uniqueDtos.length} verified Agmarknet records (${skippedCount} invalid rows skipped${
              partialError ? `; partial notice: ${partialError}` : ''
            }).`;

      return await this.recordIngestionRun({
        startedAt,
        completedAt: new Date().toISOString(),
        status,
        totalFetched,
        insertedCount: inserted,
        updatedCount: updated,
        skippedCount,
        message,
        errorDetails: partialError,
        triggeredBy,
        sourceUrl: AGMARKNET_PUBLIC_SOURCE_URL,
      });
    })().finally(() => {
      activeSyncPromise = null;
    });

    return activeSyncPromise;
  },

  isSyncRunning(): boolean {
    return activeSyncPromise !== null;
  },
};
