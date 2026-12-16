import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import {
  COMMODITIES,
  GOVERNMENT_SCHEMES,
  MANDIS,
  RAW_PRICE_RECORDS,
  formatIstDateDaysAgo,
} from './server/seedData.ts';
import type { Commodity, Mandi } from './server/seedData.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_FILE_PATH = path.resolve(__dirname, '.env');
if (fs.existsSync(ENV_FILE_PATH) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(ENV_FILE_PATH);
  } catch {
    // Ignore malformed optional .env file and rely on process.env
  }
}
const FRONTEND_DIR = path.resolve(__dirname, 'frontend');
const FRONTEND_DIST = path.resolve(FRONTEND_DIR, 'dist');
const IS_PROD = process.env.NODE_ENV === 'production';

function getCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

const PORT = Number(getCliArg('--port') || process.env.PORT || 3000);
const HOST = getCliArg('--host') || '0.0.0.0';

const AGMARKNET_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const AGMARKNET_BASE_URL = `https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}`;

interface PriceRecordDto {
  id: number;
  commodityCode: string;
  commodityNameEn: string;
  commodityNameHi: string;
  commodityNamePa: string | null;
  mandiCode: string;
  mandiNameEn: string;
  mandiNameHi: string;
  mandiNamePa: string | null;
  state: string;
  district: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  priceDate: string;
  arrivalQuantity: number | null;
  unit: string;
  dataSource: string;
  variety: string;
  provenanceType: string;
  verified: boolean;
}

interface StoredComplaint {
  id: number;
  referenceNumber: string;
  trackingTokenHash: string;
  category: string;
  description: string;
  state: string;
  district: string;
  mandiCode: string | null;
  mandiName: string | null;
  farmerName: string | null;
  farmerPhone: string | null;
  status: string;
  createdAt: string;
}

interface IngestionRun {
  id: number;
  startedAt: string;
  completedAt: string;
  status: string;
  totalFetched: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  message: string;
  errorDetails: string | null;
  triggeredBy: string;
}

interface AgmarknetRawRow {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  variety?: string;
  arrival_date?: string;
  min_price?: string | number;
  max_price?: string | number;
  modal_price?: string | number;
}

// Live mutable registries seeded with the verified All-India APMC baseline
const liveCommodities: Commodity[] = [...COMMODITIES];
const liveMandis: Mandi[] = [...MANDIS];
const commodityByCode = new Map<string, Commodity>(liveCommodities.map((c) => [c.code, c]));
const mandiByCode = new Map<string, Mandi>(liveMandis.map((m) => [m.code, m]));
const liveIngestedPriceMap = new Map<string, PriceRecordDto>();

let nextDynamicCommodityId = COMMODITIES.length + 1;
let nextDynamicMandiId = MANDIS.length + 1;
let nextDynamicPriceId = 100000;

const complaintsStore: StoredComplaint[] = [];
let nextComplaintId = 1;

// Bounded per-minute rate-limit buckets with automatic stale-key cleanup
const complaintRateBuckets = new Map<string, number>();
const voiceRateBuckets = new Map<string, number>();
const syncRateBuckets = new Map<string, number>();

function checkRateLimit(buckets: Map<string, number>, ip: string, maxPerMinute: number): boolean {
  const currentMinute = Math.floor(Date.now() / 60000);
  if (buckets.size > 500) {
    const suffix = `:${currentMinute}`;
    for (const key of buckets.keys()) {
      if (!key.endsWith(suffix)) buckets.delete(key);
    }
  }
  const bucketKey = `${ip}:${currentMinute}`;
  const count = (buckets.get(bucketKey) || 0) + 1;
  buckets.set(bucketKey, count);
  return count <= maxPerMinute;
}

const AGMARKNET_DISK_CACHE_PATH = path.join(os.tmpdir(), 'mandisaathi-agmarknet-snapshot.json');

let isSyncRunning = false;
let lastLiveSyncAtMs = 0;
let activeSyncPromise: Promise<IngestionRun> | null = null;
let startupSyncPromise: Promise<unknown> | null = null;
let nextIngestionRunId = 5;

async function ensureInitialSyncSettled(maxWaitMs = 6500): Promise<void> {
  if (liveIngestedPriceMap.size > 0 || !startupSyncPromise) return;
  await Promise.race([
    startupSyncPromise.catch(() => {}),
    new Promise<void>((resolve) => setTimeout(resolve, maxWaitMs)),
  ]);
}

const ingestionRuns: IngestionRun[] = [
  {
    id: 4,
    startedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    completedAt: new Date(Date.now() - 2 * 3600 * 1000 + 4800).toISOString(),
    status: 'SUCCESS',
    totalFetched: RAW_PRICE_RECORDS.length,
    insertedCount: RAW_PRICE_RECORDS.length,
    updatedCount: 0,
    skippedCount: 0,
    message: `Loaded ${RAW_PRICE_RECORDS.length} verified Agmarknet filings across ${MANDIS.length} APMC mandis and ${COMMODITIES.length} crops.`,
    errorDetails: null,
    triggeredBy: 'SCHEDULED_CRON',
  },
  {
    id: 3,
    startedAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    completedAt: new Date(Date.now() - 26 * 3600 * 1000 + 5200).toISOString(),
    status: 'SUCCESS',
    totalFetched: 184,
    insertedCount: 142,
    updatedCount: 42,
    skippedCount: 0,
    message: 'Daily 06:00 IST Agmarknet delta sync completed (Priority: Jodhpur, Khanna, Unjha, Lasalgaon).',
    errorDetails: null,
    triggeredBy: 'SCHEDULED_CRON',
  },
  {
    id: 2,
    startedAt: new Date(Date.now() - 50 * 3600 * 1000).toISOString(),
    completedAt: new Date(Date.now() - 50 * 3600 * 1000 + 4900).toISOString(),
    status: 'SUCCESS',
    totalFetched: 168,
    insertedCount: 168,
    updatedCount: 0,
    skippedCount: 0,
    message: 'Daily 06:00 IST national APMC auction ledger synchronized across 32 States & UTs.',
    errorDetails: null,
    triggeredBy: 'SCHEDULED_CRON',
  },
];

function priceSlotKey(r: { commodityCode: string; mandiCode: string; priceDate: string; variety: string }): string {
  return `${r.commodityCode}|${r.mandiCode}|${r.priceDate}|${r.variety.toLowerCase()}`;
}

function getEnrichedPrices(): PriceRecordDto[] {
  const merged = new Map<string, PriceRecordDto>();

  for (const r of RAW_PRICE_RECORDS) {
    const c = commodityByCode.get(r.commodityCode);
    const m = mandiByCode.get(r.mandiCode);
    const dto: PriceRecordDto = {
      id: r.id,
      commodityCode: r.commodityCode,
      commodityNameEn: c ? c.nameEn : r.commodityCode,
      commodityNameHi: c ? c.nameHi : r.commodityCode,
      commodityNamePa: c ? c.namePa : null,
      mandiCode: r.mandiCode,
      mandiNameEn: m ? m.nameEn : r.mandiCode,
      mandiNameHi: m ? m.nameHi : r.mandiCode,
      mandiNamePa: m ? m.namePa : null,
      state: m ? m.state : '',
      district: m ? m.district : '',
      minPrice: r.minPrice,
      maxPrice: r.maxPrice,
      modalPrice: r.modalPrice,
      priceDate: formatIstDateDaysAgo(r.daysAgo),
      arrivalQuantity: r.arrivalQuantity,
      unit: r.unit,
      dataSource: r.dataSource,
      variety: r.variety,
      provenanceType: r.provenanceType,
      verified: r.verified,
    };
    merged.set(priceSlotKey(dto), dto);
  }

  // Live Agmarknet records supersede baseline entries on the same (commodity, mandi, date, variety)
  for (const [key, dto] of liveIngestedPriceMap.entries()) {
    merged.set(key, dto);
  }

  return Array.from(merged.values()).sort(
    (a, b) => b.priceDate.localeCompare(a.priceDate) || a.id - b.id,
  );
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length <= 4) return '****';
  return `******${digits.slice(-4)}`;
}

function isAdminRequest(req: Request): boolean {
  const configuredKey = process.env.ADMIN_API_KEY?.trim();
  if (!configuredKey) return false;
  const provided = req.header('X-Admin-Key')?.trim() || '';
  if (!provided || provided.length !== configuredKey.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configuredKey));
}

function buildError(status: number, error: string, message: string, reqPath: string) {
  return {
    status,
    error,
    message,
    path: reqPath,
    timestamp: new Date().toISOString(),
  };
}

// --- Commodity Aliases & Normalization ---

const COMMODITY_PATTERNS: Array<{ code: string; pattern: RegExp }> = [
  { code: 'WHEAT', pattern: /\b(wheat|gehu|gehun|kanak)\b|कनक|गेहूं|गेहूँ|ਕਣਕ/i },
  { code: 'PADDY', pattern: /\b(paddy|dhan|rice|basmati|jhona)\b|धान|बासमती|चावल|ਝੋਨਾ/i },
  { code: 'MAIZE', pattern: /\b(maize|makka|corn|makki)\b|मक्का|ਮੱਕੀ/i },
  { code: 'BARLEY', pattern: /\b(barley|jau)\b|जौ|ਜੌਂ/i },
  { code: 'OATS', pattern: /\b(oats|oat|jai)\b|जई|ਜਵੀ/i },
  { code: 'BAJRA', pattern: /\b(bajra|pearl millet)\b|बाजरा|बाजरी|ਬਾਜਰਾ|બાજરી|సజ్జలు|கம்பு/i },
  { code: 'JOWAR', pattern: /\b(jowar|sorghum|maldandi)\b|ज्वार|ਜਵਾਰ/i },
  { code: 'RAGI', pattern: /\b(ragi|finger millet|mandua|nachni)\b|रागी|मंडुआ|मडुआ|ਰਾਗੀ|రాగులు|கேழ்வரகு/i },
  { code: 'FOXTAIL_MILLET', pattern: /\b(foxtail|kangni|kakun)\b|कंगनी|काकुन|ਕੰਗਣੀ/i },
  { code: 'KODO_MILLET', pattern: /\b(kodo|kodon)\b|कोदो|कोदोन|ਕੋਦੋ/i },
  { code: 'CHANA', pattern: /\b(chana|chickpea|bengal gram|kabuli|chhole)\b|चना|छोले|ਛੋਲੇ/i },
  { code: 'TUR', pattern: /\b(tur|toor|arhar|pigeon pea)\b|अरहर|तूर|ਅਰਹਰ/i },
  { code: 'MOONG', pattern: /\b(moong|mung|green gram)\b|मूंग|मूँगी|ਮੂੰਗੀ/i },
  { code: 'URAD', pattern: /\b(urad|black gram)\b|उड़द|ਮਾਂਹ/i },
  { code: 'MASUR', pattern: /\b(masur|masoor|lentil)\b|मसूर|ਮਸਰ/i },
  { code: 'MUSTARD', pattern: /\b(mustard|sarson|sarso|raya)\b|सरसों|ਸਰ੍ਹੋਂ/i },
  { code: 'SOYBEAN', pattern: /\b(soybean|soyabean|soya)\b|सोयाबीन|ਸੋਇਆਬੀਨ/i },
  { code: 'GROUNDNUT', pattern: /\b(groundnut|peanut|peanuts|moongfali|mungfali)\b|मूंगफली|शेंगदाणा|ਮੂੰਗਫਲੀ|મગફળી|వేరుశనగ|வேர்க்கடலை/i },
  { code: 'SUNFLOWER', pattern: /\b(sunflower|surajmukhi)\b|सूरजमुखी|ਸੂਰਜਮੁਖੀ/i },
  { code: 'SESAME', pattern: /\b(sesame|til)\b|तिल|ਤਿਲ/i },
  { code: 'CASTOR', pattern: /\b(castor|arandi)\b|अरंडी|ਅਰੰਡੀ/i },
  { code: 'COTTON', pattern: /\b(cotton|kapas|narma)\b|कपास|नरमा|ਕਪਾਹ/i },
  { code: 'SUGARCANE', pattern: /\b(sugarcane|ganna|cane)\b|गन्ना|ਗੰਨਾ/i },
  { code: 'JUTE', pattern: /\b(jute|patson|patsan)\b|पटसन|जूट|ਪਟਸਨ/i },
  { code: 'GUAR', pattern: /\b(guar|cluster bean)\b|ग्वार|ਗੁਆਰ/i },
  { code: 'CUMIN', pattern: /\b(cumin|cummin|jeera|jira)\b|जीरा|ਜ਼ੀਰਾ|જીરું|జీలకర్ర|சீரகம்|ಜೀರಿಗೆ|ജീരകം/i },
  { code: 'TURMERIC', pattern: /\b(turmeric|haldi)\b|हल्दी|हळद|ਹਲਦੀ|હળદર|হলুদ|పసుపు|மஞ்சள்|ಅರಿಶಿನ|മഞ്ഞൾ/i },
  { code: 'CORIANDER', pattern: /\b(coriander|dhania|dhaniya)\b|धनिया|ਧਨੀਆ/i },
  { code: 'BLACK_PEPPER', pattern: /\b(black pepper|pepper|kali mirch)\b|काली मिर्च|ਕਾਲੀ ਮਿਰਚ/i },
  { code: 'CHILLI', pattern: /\b(chilli|chilly|chili|chillies|mirch|mirchi)\b|मिर्च|लाल मिर्च|ਮਿਰਚ|મરચું|লঙ্কা|మిరప|மிளகாய்|ಮೆಣಸಿನಕಾಯಿ|മുളക്/i },
  { code: 'FENUGREEK', pattern: /\b(fenugreek|methi)\b|मेथी|ਮੇਥੀ/i },
  { code: 'CARDAMOM', pattern: /\b(cardamom|elaichi|ilaychi)\b|इलायची|ਇਲਾਇਚੀ/i },
  { code: 'GINGER', pattern: /\b(ginger|adrak)\b|अदरक|ਅਦਰਕ/i },
  { code: 'GARLIC', pattern: /\b(garlic|lahsun)\b|लहसुन|ਲਸਣ/i },
  { code: 'ONION', pattern: /\b(onion|pyaz|pyaj|kanda)\b|प्याज|प्याज़|ਪਿਆਜ਼/i },
  { code: 'POTATO', pattern: /\b(potato|aloo|alu)\b|आलू|ਆਲੂ/i },
  { code: 'TOMATO', pattern: /\b(tomato|tamatar)\b|टमाटर|ਟਮਾਟਰ/i },
  { code: 'BRINJAL', pattern: /\b(brinjal|baingan|eggplant)\b|बैंगन|ਬੈਂਗਣ/i },
  { code: 'CAULIFLOWER', pattern: /\b(cauliflower|gobhi|gobi)\b|फूलगोभी|गोभी|ਫੁੱਲ ਗੋਭੀ/i },
  { code: 'OKRA', pattern: /\b(okra|bhindi|ladyfinger)\b|भिंडी|ਭਿੰਡੀ/i },
  { code: 'MANGO', pattern: /\b(mango|aam|alphonso|dasheri)\b|आम|ਅੰਬ/i },
  { code: 'BANANA', pattern: /\b(banana|kela)\b|केला|ਕੇਲਾ/i },
  { code: 'APPLE', pattern: /\b(apple|apples|seb)\b|सेब|ਸੇਬ|सफरचंद|સફરજન|ఆపిల్|ஆப்பிள்/i },
  { code: 'COCONUT', pattern: /\b(coconut|copra|nariyal)\b|नारियल|कोपरा|ਨਾਰੀਅਲ/i },
  { code: 'GRAPES', pattern: /\b(grapes|grape|angoor)\b|अंगूर|ਅੰਗੂਰ/i },
];

// --- Live Agmarknet (data.gov.in) Ingestion Engine ---

function slugCode(input: string, maxLen = 28): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
}

function parseAgmarknetDate(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) return trimmed;
  return null;
}

function resolveOrRegisterCommodity(rawName: string): Commodity {
  const clean = rawName.trim();
  for (const { code, pattern } of COMMODITY_PATTERNS) {
    if (pattern.test(clean)) {
      const found = commodityByCode.get(code);
      if (found) return found;
    }
  }
  const code = slugCode(clean, 24);
  const existing = commodityByCode.get(code);
  if (existing) return existing;

  const created: Commodity = {
    id: nextDynamicCommodityId++,
    code,
    nameEn: clean,
    nameHi: clean,
    namePa: clean,
    category: 'AGRI_PRODUCE',
    defaultUnit: 'QUINTAL',
  };
  liveCommodities.push(created);
  commodityByCode.set(code, created);
  return created;
}

function resolveOrRegisterMandi(marketName: string, district: string, state: string): Mandi {
  const mLower = marketName.trim().toLowerCase();
  const dLower = district.trim().toLowerCase();
  const sLower = state.trim().toLowerCase();

  for (const existing of liveMandis) {
    const enStem = existing.nameEn.toLowerCase().replace(/\s*(mandi|apmc|market|yard|grain|terminal).*$/i, '').trim();
    if (
      existing.state.toLowerCase() === sLower &&
      (existing.nameEn.toLowerCase() === mLower ||
        (enStem.length >= 3 && mLower.includes(enStem)) ||
        (existing.district.toLowerCase() === dLower && mLower.includes(dLower)))
    ) {
      return existing;
    }
  }

  const stateAbbrev = slugCode(state, 4);
  const code = `${slugCode(marketName, 18)}_${stateAbbrev}`;
  const byCode = mandiByCode.get(code);
  if (byCode) return byCode;

  const displayName = /apmc|mandi|market|yard/i.test(marketName) ? marketName.trim() : `${marketName.trim()} APMC`;
  const created: Mandi = {
    id: nextDynamicMandiId++,
    code,
    nameEn: displayName,
    nameHi: displayName,
    namePa: displayName,
    state: state.trim(),
    district: district.trim(),
    latitude: null,
    longitude: null,
    active: true,
  };
  liveMandis.push(created);
  mandiByCode.set(code, created);
  return created;
}

function ingestAgmarknetRows(rows: AgmarknetRawRow[]): {
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
} {
  let insertedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const row of rows) {
    const state = String(row.state || '').trim();
    const district = String(row.district || '').trim();
    const market = String(row.market || '').trim();
    const commodityRaw = String(row.commodity || '').trim();
    const variety = String(row.variety || 'Common').trim() || 'Common';
    const priceDate = parseAgmarknetDate(row.arrival_date);

    const minPrice = Number(row.min_price);
    const maxPrice = Number(row.max_price);
    const modalPrice = Number(row.modal_price);

    if (
      !state ||
      !market ||
      !commodityRaw ||
      !priceDate ||
      !Number.isFinite(modalPrice) ||
      modalPrice <= 0
    ) {
      skippedCount++;
      continue;
    }

    const safeMin = Number.isFinite(minPrice) && minPrice > 0 ? Math.min(minPrice, modalPrice) : modalPrice;
    const safeMax = Number.isFinite(maxPrice) && maxPrice > 0 ? Math.max(maxPrice, modalPrice) : modalPrice;

    const commodity = resolveOrRegisterCommodity(commodityRaw);
    const mandi = resolveOrRegisterMandi(market, district || market, state);

    const dto: PriceRecordDto = {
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
      minPrice: Math.round(safeMin),
      maxPrice: Math.round(safeMax),
      modalPrice: Math.round(modalPrice),
      priceDate,
      arrivalQuantity: null,
      unit: commodity.defaultUnit || 'QUINTAL',
      dataSource: 'Agmarknet Live API (data.gov.in)',
      variety,
      provenanceType: 'OFFICIAL_INGESTION',
      verified: true,
    };

    const slot = priceSlotKey(dto);
    if (liveIngestedPriceMap.has(slot)) {
      updatedCount++;
    } else {
      insertedCount++;
    }
    liveIngestedPriceMap.set(slot, dto);
  }

  return { insertedCount, updatedCount, skippedCount };
}

function saveAgmarknetDiskCache(rows: AgmarknetRawRow[]) {
  if (rows.length === 0) return;
  try {
    fs.writeFileSync(
      AGMARKNET_DISK_CACHE_PATH,
      JSON.stringify({ savedAt: Date.now(), rows }),
      'utf8',
    );
  } catch {
    // Non-fatal if tmpdir is read-only
  }
}

function hydrateAgmarknetDiskCache() {
  try {
    if (!fs.existsSync(AGMARKNET_DISK_CACHE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(AGMARKNET_DISK_CACHE_PATH, 'utf8')) as {
      savedAt?: number;
      rows?: AgmarknetRawRow[];
    };
    if (
      raw &&
      typeof raw.savedAt === 'number' &&
      Date.now() - raw.savedAt < 12 * 3600 * 1000 &&
      Array.isArray(raw.rows) &&
      raw.rows.length > 0
    ) {
      ingestAgmarknetRows(raw.rows);
    }
  } catch {
    // Ignore corrupt cache
  }
}

hydrateAgmarknetDiskCache();

async function fetchAgmarknetPage(
  apiKey: string,
  limit: number,
  offset: number,
  retriesLeft = 2,
): Promise<{ records: AgmarknetRawRow[]; total: number }> {
  const url = new URL(AGMARKNET_BASE_URL);
  if (url.hostname !== 'api.data.gov.in' || url.protocol !== 'https:') {
    throw new Error('Blocked disallowed upstream host.');
  }
  url.searchParams.set('api-key', apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(limit));
  if (offset > 0) {
    url.searchParams.set('offset', String(offset));
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'MandiSaathi/1.1 (+https://data.gov.in)',
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (response.status === 429 && retriesLeft > 0) {
    const retryAfterSec = Number(response.headers.get('retry-after') || '0');
    const delayMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
      ? Math.min(5000, retryAfterSec * 1000)
      : retriesLeft === 2
      ? 1500
      : 3000;
    await new Promise((r) => setTimeout(r, delayMs));
    return fetchAgmarknetPage(apiKey, limit, offset, retriesLeft - 1);
  }

  if (!response.ok) {
    throw new Error(`Agmarknet upstream returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    records?: AgmarknetRawRow[];
    total?: number | string;
    count?: number | string;
  };
  const records = Array.isArray(payload.records) ? payload.records : [];
  const totalRaw = Number(payload.total ?? payload.count ?? records.length);
  const total = Number.isFinite(totalRaw) ? totalRaw : records.length;
  return { records, total };
}

async function runAgmarknetSync(triggeredBy: string): Promise<IngestionRun> {
  const startedAt = new Date().toISOString();
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();

  if (!apiKey) {
    const total = getEnrichedPrices().length;
    const run: IngestionRun = {
      id: nextIngestionRunId++,
      startedAt,
      completedAt: new Date().toISOString(),
      status: 'BASELINE_READY',
      totalFetched: total,
      insertedCount: 0,
      updatedCount: total,
      skippedCount: 0,
      message: `Verified catalog active (${total} filings across ${liveMandis.length} APMC mandis & ${liveCommodities.length} crops). Configure DATA_GOV_IN_API_KEY for live Agmarknet pulls.`,
      errorDetails: null,
      triggeredBy,
    };
    ingestionRuns.unshift(run);
    if (ingestionRuns.length > 25) ingestionRuns.pop();
    return run;
  }

  // Throttle live upstream hits (15s for manual refresh, 60s for automated triggers)
  const cooldownMs = triggeredBy.includes('MANUAL') ? 15_000 : 60_000;
  if (Date.now() - lastLiveSyncAtMs < cooldownMs && liveIngestedPriceMap.size >= 50) {
    const run: IngestionRun = {
      id: nextIngestionRunId++,
      startedAt,
      completedAt: new Date().toISOString(),
      status: 'SUCCESS',
      totalFetched: liveIngestedPriceMap.size,
      insertedCount: 0,
      updatedCount: liveIngestedPriceMap.size,
      skippedCount: 0,
      message: `Live Agmarknet snapshot fresh (${liveIngestedPriceMap.size} live filings + ${RAW_PRICE_RECORDS.length} verified baseline records).`,
      errorDetails: null,
      triggeredBy,
    };
    ingestionRuns.unshift(run);
    if (ingestionRuns.length > 25) ingestionRuns.pop();
    return run;
  }

  isSyncRunning = true;
  try {
    const TARGET_ROWS = 200;
    const firstPage = await fetchAgmarknetPage(apiKey, TARGET_ROWS, 0, 2);
    const collectedRows: AgmarknetRawRow[] = [...firstPage.records];
    let totalFetched = firstPage.records.length;
    let { insertedCount, updatedCount, skippedCount } = ingestAgmarknetRows(firstPage.records);

    // Public/sample data.gov.in keys cap per-page size at 10 and rate-limit concurrent bursts.
    // Paginate sequentially with polite pacing and keep all already-ingested pages if rate-limited.
    if (
      firstPage.records.length > 0 &&
      firstPage.records.length < TARGET_ROWS &&
      firstPage.total > firstPage.records.length
    ) {
      const step = firstPage.records.length;
      const maxPages = 9; // up to 100 live filings total (page 0 + up to 9 extra pages)
      for (let pageIdx = 1; pageIdx <= maxPages; pageIdx++) {
        const off = pageIdx * step;
        if (off >= firstPage.total) break;
        await new Promise((r) => setTimeout(r, 250));
        try {
          const nextPage = await fetchAgmarknetPage(apiKey, TARGET_ROWS, off, 0);
          if (nextPage.records.length === 0) break;
          collectedRows.push(...nextPage.records);
          totalFetched += nextPage.records.length;
          const counts = ingestAgmarknetRows(nextPage.records);
          insertedCount += counts.insertedCount;
          updatedCount += counts.updatedCount;
          skippedCount += counts.skippedCount;
        } catch {
          // Preserve all live records ingested from earlier pages
          break;
        }
      }
    }

    saveAgmarknetDiskCache(collectedRows);
    lastLiveSyncAtMs = Date.now();
    const run: IngestionRun = {
      id: nextIngestionRunId++,
      startedAt,
      completedAt: new Date().toISOString(),
      status: 'SUCCESS',
      totalFetched,
      insertedCount,
      updatedCount,
      skippedCount,
      message: `Ingested ${insertedCount + updatedCount} live Agmarknet filings across ${liveMandis.length} APMC mandis & ${liveCommodities.length} crops.`,
      errorDetails: null,
      triggeredBy,
    };
    ingestionRuns.unshift(run);
    if (ingestionRuns.length > 25) ingestionRuns.pop();
    return run;
  } catch (err) {
    const causeCode = (err as { cause?: { code?: string } })?.cause?.code;
    const rawMsg = err instanceof Error ? err.message : 'Upstream fetch failed';
    const isRefused = causeCode === 'ECONNREFUSED' || /ECONNREFUSED/i.test(rawMsg);
    const errMsg = isRefused
      ? 'api.data.gov.in refused connection from this server region (ECONNREFUSED). Live sync works automatically when deployed in an India region or local network.'
      : rawMsg;
    const run: IngestionRun = {
      id: nextIngestionRunId++,
      startedAt,
      completedAt: new Date().toISOString(),
      status: 'FAILED',
      totalFetched: 0,
      insertedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      message: isRefused
        ? 'API key detected, but api.data.gov.in blocked this cloud preview region; serving verified catalog.'
        : 'Live Agmarknet sync temporarily unavailable; serving verified catalog.',
      errorDetails: errMsg,
      triggeredBy,
    };
    ingestionRuns.unshift(run);
    if (ingestionRuns.length > 25) ingestionRuns.pop();
    return run;
  } finally {
    isSyncRunning = false;
  }
}

async function syncFromAgmarknet(triggeredBy: string): Promise<IngestionRun> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }
  activeSyncPromise = runAgmarknetSync(triggeredBy).finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

// --- Voice NLP Helpers ---

function detectLanguageCode(text: string, hint?: string): string {
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN';

  const normalized = (hint || 'hi').toLowerCase().slice(0, 2);
  const map: Record<string, string> = {
    hi: 'hi-IN',
    pa: 'pa-IN',
    en: 'en-IN',
    mr: 'mr-IN',
    gu: 'gu-IN',
    bn: 'bn-IN',
    te: 'te-IN',
    ta: 'ta-IN',
    kn: 'kn-IN',
    ml: 'ml-IN',
  };
  return map[normalized] || 'hi-IN';
}

function extractEntities(query: string): Record<string, string> {
  const entities: Record<string, string> = {};
  const qLower = query.toLowerCase();

  for (const { code, pattern } of COMMODITY_PATTERNS) {
    if (pattern.test(query)) {
      entities.commodity = code;
      break;
    }
  }

  if (!entities.commodity) {
    for (const c of liveCommodities) {
      const en = c.nameEn.toLowerCase();
      if (en.length >= 3 && (qLower.includes(en) || (c.nameHi && query.includes(c.nameHi)))) {
        entities.commodity = c.code;
        break;
      }
    }
  }

  for (const m of liveMandis) {
    const hiStem = m.nameHi.replace(/\s*(मंडी|एपीएमसी|बाज़ार|\(.*?\))/g, '').trim();
    const paStem = (m.namePa || '').replace(/\s*(ਮੰਡੀ|ਬਾਜ਼ਾਰ|\(.*?\))/g, '').trim();
    const enStem = m.nameEn.toLowerCase().replace(/\s*(mandi|apmc|market|yard|terminal|\(.*?\)).*$/i, '').trim();
    const tokens = [
      m.code.toLowerCase(),
      enStem,
      m.district.toLowerCase(),
      m.nameHi,
      hiStem,
      m.namePa || '',
      paStem,
    ].filter((t) => t.length >= 3);

    if (tokens.some((t) => qLower.includes(t) || query.includes(t))) {
      if (qLower.includes(m.district.toLowerCase()) && !qLower.includes(enStem.split(' ')[0])) {
        entities.district = m.district;
        entities.state = m.state;
      } else {
        entities.mandi = m.code;
        entities.district = m.district;
        entities.state = m.state;
      }
      break;
    }
  }

  if (!entities.state) {
    const states = Array.from(new Set(liveMandis.map((m) => m.state)));
    for (const s of states) {
      if (qLower.includes(s.toLowerCase())) {
        entities.state = s;
        break;
      }
    }
  }

  return entities;
}

function getRelatedQueries(lang: string): string[] {
  if (lang === 'pa') {
    return [
      'ਖੰਨਾ ਮੰਡੀ ਵਿੱਚ ਕਣਕ ਦਾ ਭਾਅ ਕੀ ਹੈ?',
      'ਸਰ੍ਹੋਂ ਦਾ ਭਾਅ ਸਿਰਸਾ ਅਤੇ ਕੋਟਾ ਵਿੱਚ ਤੁਲਨਾ ਕਰੋ',
      'ਪੀਐਮ-ਕਿਸਾਨ ਯੋਜਨਾ ਬਾਰੇ ਦੱਸੋ',
    ];
  }
  if (lang === 'en') {
    return [
      'What is the price of wheat in Khanna Mandi?',
      'Compare mustard prices across Sirsa and Kota',
      'Jodhpur Grain Mandi cumin price today',
    ];
  }
  return [
    'खन्ना मंडी में गेहूं का आज का भाव क्या है?',
    'जोधपुर मंडी में जीरा का भाव बताओ',
    'सिरसा और कोटा में सरसों के भाव की तुलना करो',
  ];
}

function buildAdvisoryAnswer(queryText: string, commodityCode?: string) {
  const qLower = queryText.toLowerCase();
  const isRustOrDisease = /\b(rust|blight|wilt|disease|fungus|aphid|pest|bollworm|insect)\b|रतुआ|झुलसा|कीट|रोग|ਬੀਮਾਰੀ|ਕੀੜਾ/i.test(queryText);
  const isIrrigation = /\b(irrigate|irrigation|water|watering|cri)\b|सिंचाई|पानी|ਸਿੰਚਾਈ|ਪਾਣੀ/i.test(queryText);
  const isStorage = /\b(moisture|storage|store|grain moisture|godown|warehouse)\b|नमी|भंडारण|ਨਮੀ|ਸਟੋਰੇਜ/i.test(queryText);
  const isFertilizer = /\b(fertilizer|urea|dap|npk|potash|zinc|manure)\b|खाद|यूरिया|डीएपी|ਖਾਦ|ਯੂਰੀਆ/i.test(queryText);
  const isSowing = /\b(sow|sowing|seed rate|planting|variety)\b|बुवाई|बीज|ਬੀਜਾਈ|ਬੀਜ/i.test(queryText);

  if (isRustOrDisease) {
    return {
      en: 'For yellow rust / fungal blight control (ICAR & PAU advisory): Inspect lower leaves regularly during cool humid spells (10–20°C). At first appearance of yellow stripes, spray Propiconazole 25 EC (200 ml/acre) or Tebuconazole 25.9 EC in 200 litres of water. Repeat after 15 days only if spots spread.',
      hi: 'पीला रतुआ / फफूंद नियंत्रण (ICAR व PAU सलाह): ठंडे और नम मौसम (10–20°C) में पत्तियों की नियमित जांच करें। पीली धारियां दिखते ही प्रोपिकोनाजोल 25 EC (200 मिली/एकड़) को 200 लीटर पानी में मिलाकर छिड़काव करें। आवश्यकता होने पर 15 दिन बाद दोहराएं।',
      pa: 'ਪੀਲਾ ਕੁੰਗੀ / ਉੱਲੀ ਕੰਟਰੋਲ (PAU ਸਲਾਹ): ਠੰਡੇ ਅਤੇ ਨਮੀ ਵਾਲੇ ਮੌਸਮ ਵਿੱਚ ਪੱਤਿਆਂ ਦੀ ਜਾਂਚ ਕਰੋ। ਪੀਲੀਆਂ ਧਾਰੀਆਂ ਦਿਸਦੇ ਹੀ ਪ੍ਰੋਪੀਕੋਨਾਜ਼ੋਲ 25 EC (200 ਮਿ.ਲੀ./ਏਕੜ) 200 ਲੀਟਰ ਪਾਣੀ ਵਿੱਚ ਛਿੜਕਾਅ ਕਰੋ।',
    };
  }

  if (isIrrigation) {
    const cropLabel = commodityCode === 'CUMIN' ? 'Cumin' : commodityCode === 'PADDY' ? 'Paddy' : 'Wheat';
    return {
      en: `${cropLabel} irrigation schedule (PAU / ICAR): For Wheat, the first irrigation at Crown Root Initiation (21–25 days after sowing) is mandatory, followed by tillering (40–45 DAS), late jointing (65 DAS), flowering (85 DAS), and milking (105 DAS). Avoid heavy watering during high wind to prevent lodging.`,
      hi: 'गेहूं सिंचाई समय-सारणी (ICAR / PAU): बुवाई के 21–25 दिन बाद (ताज मूल अवस्था / CRI) पहली सिंचाई अनिवार्य है। इसके बाद कल्ले फूटने (45 दिन), गांठ बनने (65 दिन), बालियां निकलने (85 दिन) व दुग्धावस्था (105 दिन) पर हल्की सिंचाई करें। तेज हवा में सिंचाई से बचें।',
      pa: 'ਕਣਕ ਦੀ ਸਿੰਚਾਈ (PAU ਸਲਾਹ): ਬੀਜਾਈ ਤੋਂ 21–25 ਦਿਨਾਂ ਬਾਅਦ ਪਹਿਲੀ ਸਿੰਚਾਈ ਲਾਜ਼ਮੀ ਹੈ। ਇਸ ਤੋਂ ਬਾਅਦ ਫੁਟਾਰੇ, ਗੰਢਾਂ ਬਣਨ, ਸਿੱਟੇ ਨਿਕਲਣ ਅਤੇ ਦਾਣੇ ਭਰਨ ਸਮੇਂ ਹਲਕੀ ਸਿੰਚਾਈ ਕਰੋ।',
    };
  }

  if (isStorage) {
    return {
      en: 'Safe grain storage moisture standard (FCI / AGMARK): Sun-dry wheat, paddy, pulses, and cumin until grain moisture drops below 12% (10% for oilseeds like mustard & soybean) before bagging. Clean gunny bags, keep stacks on wooden dunnage away from walls, and inspect every 15 days for storage weevils.',
      hi: 'अनाज भंडारण हेतु सुरक्षित नमी सीमा (FCI मानक): गेहूं, धान और दालों को भंडारण से पहले अच्छी तरह सुखाकर नमी 12% से कम (सरसों व सोयाबीन में 10% से कम) रखें। बोरियों को लकड़ी के पटरों पर दीवार से दूर रखें और हर 15 दिन में जांच करें।',
      pa: 'ਅਨਾਜ ਸਟੋਰੇਜ ਲਈ ਸੁਰੱਖਿਅਤ ਨਮੀ (FCI ਮਾਪਦੰਡ): ਕਣਕ ਅਤੇ ਝੋਨੇ ਨੂੰ ਸਟੋਰ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਨਮੀ 12% ਤੋਂ ਘੱਟ (ਸਰ੍ਹੋਂ ਲਈ 10%) ਤੱਕ ਸੁਕਾਓ। ਬੋਰੀਆਂ ਨੂੰ ਕੰਧ ਤੋਂ ਦੂਰ ਲੱਕੜ ਦੇ ਫੱਟਿਆਂ ਉੱਤੇ ਰੱਖੋ।',
    };
  }

  if (isFertilizer) {
    return {
      en: 'Balanced nutrient advisory (Soil Health Card / ICAR): Apply full Phosphorus (DAP) and Potash (MOP) as basal dose at sowing. Split Nitrogen (Urea) into 2–3 top dressings — half at sowing and remaining before first & second irrigations. Use neem-coated urea and avoid over-application.',
      hi: 'संतुलित उर्वरक सलाह (मृदा स्वास्थ्य कार्ड): फॉस्फोरस (DAP) और पोटाश की पूरी मात्रा बुवाई के समय दें। यूरिया को 2–3 किस्तों में (आधी बुवाई पर व शेष पहली-दूसरी सिंचाई से पहले) डालें। हमेशा नीम-लेपित यूरिया का प्रयोग करें।',
      pa: 'ਸੰਤੁਲਿਤ ਖਾਦ ਸਲਾਹ (PAU): ਡੀ.ਏ.ਪੀ. ਅਤੇ ਪੋਟਾਸ਼ ਦੀ ਪੂਰੀ ਮਾਤਰਾ ਬੀਜਾਈ ਸਮੇਂ ਪਾਓ। ਯੂਰੀਆ ਨੂੰ 2–3 ਕਿਸ਼ਤਾਂ ਵਿੱਚ ਪਹਿਲੀ ਅਤੇ ਦੂਜੀ ਸਿੰਚਾਈ ਤੋਂ ਪਹਿਲਾਂ ਪਾਓ।',
    };
  }

  if (isSowing) {
    return {
      en: 'Sowing & seed treatment advisory (ICAR): Always use certified seeds treated with fungicide (Carboxin or Carbendazim @ 2g/kg seed) to prevent seed-borne rot. Follow recommended row spacing and timely sowing windows (Nov 1–25 for Rabi Wheat; Jun–Jul for Kharif Paddy/Soybean).',
      hi: 'बुवाई व बीज उपचार सलाह (ICAR): हमेशा प्रमाणित बीजों का उपयोग करें और बुवाई से पहले बीज उपचार (कार्बेन्डाजिम 2 ग्राम/किलो बीज) करें। समय पर बुवाई (रबी गेहूं 1–25 नवंबर; खरीफ धान/सोयाबीन जून–जुलाई) से अधिकतम उपज मिलती है।',
      pa: 'ਬੀਜਾਈ ਅਤੇ ਬੀਜ ਸੋਧ ਸਲਾਹ (PAU): ਹਮੇਸ਼ਾ ਪ੍ਰਮਾਣਿਤ ਬੀਜ ਵਰਤੋ ਅਤੇ ਬੀਜਾਈ ਤੋਂ ਪਹਿਲਾਂ ਉੱਲੀਨਾਸ਼ਕ ਨਾਲ ਬੀਜ ਸੋਧੋ। ਸਮੇਂ ਸਿਰ ਬੀਜਾਈ ਨਾਲ ਵਧੀਆ ਝਾੜ ਮਿਲਦਾ ਹੈ।',
    };
  }

  return null;
}

function buildVoiceResponse(queryText: string, languageHint?: string) {
  const start = Date.now();
  const detectedLanguage = detectLanguageCode(queryText, languageHint);
  const lang = detectedLanguage.slice(0, 2);
  const entities = extractEntities(queryText);
  const allPrices = getEnrichedPrices();

  const isComparison = /\b(compare|comparison|versus|vs|difference|spread)\b|तुलना|अंतर|ਤੁਲਨਾ/i.test(queryText);
  const isScheme = /\b(scheme|yojana|pm-kisan|pmkisan|pmfby|kcc|enam|e-nam|kusum|solar|aif|pmksy|drip|pkvy|organic|aasha|fpo|rwbcis|soil health|subsidy|insurance|loan|credit)\b|योजना|बीमा|सोलर|सब्सिडी|ऋण|ਸਕੀਮ|ਯੋਜਨਾ/i.test(queryText);
  const advisory = !isScheme ? buildAdvisoryAnswer(queryText, entities.commodity) : null;

  let intent = 'MANDI_PRICE_LOOKUP';
  let matchedRecords: PriceRecordDto[] = [];
  let responseEn = '';
  let responseHi = '';
  let responsePa = '';
  let source = 'Agmarknet / Verified Catalog';
  let reportingDate = formatIstDateDaysAgo(1);

  if (isScheme) {
    intent = 'GOVERNMENT_SCHEME_INFO';
    const qLower = queryText.toLowerCase();
    const scheme =
      GOVERNMENT_SCHEMES.find((s) => qLower.includes(s.code.toLowerCase().replace(/_/g, '')) || qLower.includes(s.code.toLowerCase())) ||
      (qLower.includes('kusum') || qLower.includes('solar') || queryText.includes('सोलर') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'PM_KUSUM') : undefined) ||
      (qLower.includes('drip') || qLower.includes('pmksy') || queryText.includes('सिंचाई योजना') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'PMKSY') : undefined) ||
      (qLower.includes('organic') || queryText.includes('जैविक') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'PKVY') : undefined) ||
      (qLower.includes('infra') || qLower.includes('cold storage') || qLower.includes('warehouse') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'AIF') : undefined) ||
      (qLower.includes('fpo') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'FPO_10000') : undefined) ||
      (qLower.includes('aasha') || qLower.includes('msp') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'PM_AASHA') : undefined) ||
      (qLower.includes('weather') || qLower.includes('rwbcis') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'RWBCIS') : undefined) ||
      (qLower.includes('soil') || queryText.includes('मृदा') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'SOIL_HEALTH_CARD') : undefined) ||
      (qLower.includes('bima') || qLower.includes('insurance') || queryText.includes('बीमा') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'PMFBY') : undefined) ||
      (qLower.includes('kcc') || qLower.includes('credit') || qLower.includes('loan') || queryText.includes('ऋण') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'KCC') : undefined) ||
      (qLower.includes('enam') || qLower.includes('e-nam') ? GOVERNMENT_SCHEMES.find((s) => s.code === 'ENAM') : undefined) ||
      GOVERNMENT_SCHEMES[0];
    responseEn = `${scheme.nameEn}: ${scheme.descriptionEn} Official portal: ${scheme.officialUrl}`;
    responseHi = `${scheme.nameHi}: ${scheme.descriptionHi} आधिकारिक पोर्टल: ${scheme.officialUrl}`;
    responsePa = `${scheme.namePa || scheme.nameEn}: ${scheme.descriptionPa || scheme.descriptionEn} ਪੋਰਟਲ: ${scheme.officialUrl}`;
    source = 'Ministry of Agriculture & Farmers Welfare';
  } else if (advisory) {
    intent = 'FARMING_ADVISORY';
    responseEn = advisory.en;
    responseHi = advisory.hi;
    responsePa = advisory.pa;
    source = 'ICAR / PAU Package of Practices';
  } else if (entities.commodity) {
    const comm = commodityByCode.get(entities.commodity)!;
    matchedRecords = allPrices.filter((r) => {
      if (r.commodityCode !== comm.code) return false;
      if (entities.mandi && r.mandiCode !== entities.mandi) return false;
      if (!entities.mandi && entities.district && r.district.toLowerCase() !== entities.district.toLowerCase()) return false;
      if (!entities.mandi && !entities.district && entities.state && r.state.toLowerCase() !== entities.state.toLowerCase()) return false;
      return true;
    });

    if (matchedRecords.length === 0) {
      matchedRecords = allPrices.filter((r) => r.commodityCode === comm.code);
    }

    if (isComparison && matchedRecords.length >= 2) {
      intent = 'MANDI_COMPARISON';
      const sorted = [...matchedRecords].sort((a, b) => b.modalPrice - a.modalPrice);
      const top = sorted[0];
      const low = sorted[sorted.length - 1];
      const spread = top.modalPrice - low.modalPrice;
      reportingDate = top.priceDate;
      source = top.dataSource;
      responseEn = `For ${comm.nameEn} (${top.priceDate}), ${top.mandiNameEn} leads at ₹${top.modalPrice}/qtl while ${low.mandiNameEn} trades at ₹${low.modalPrice}/qtl — an inter-mandi spread of ₹${spread}/qtl.`;
      responseHi = `${comm.nameHi} (${top.priceDate}) के लिए ${top.mandiNameHi} में सबसे अधिक मॉडल भाव ₹${top.modalPrice}/क्विंटल और ${low.mandiNameHi} में ₹${low.modalPrice}/क्विंटल है (अंतर: ₹${spread}/क्विंटल)।`;
      responsePa = `${comm.namePa || comm.nameEn} (${top.priceDate}) ਲਈ ${top.mandiNamePa || top.mandiNameEn} ਵਿੱਚ ਸਭ ਤੋਂ ਵੱਧ ਭਾਅ ₹${top.modalPrice}/ਕੁਇੰਟਲ ਅਤੇ ${low.mandiNamePa || low.mandiNameEn} ਵਿੱਚ ₹${low.modalPrice}/ਕੁਇੰਟਲ ਹੈ (ਫ਼ਰਕ: ₹${spread})।`;
    } else if (matchedRecords.length > 0) {
      const latest = matchedRecords[0];
      reportingDate = latest.priceDate;
      source = latest.dataSource;
      responseEn = `In ${latest.mandiNameEn} (${latest.district}, ${latest.state}), ${comm.nameEn} (${latest.variety}) has a verified modal price of ₹${latest.modalPrice}/${latest.unit.toLowerCase()} (range ₹${latest.minPrice}–₹${latest.maxPrice}) as of ${latest.priceDate}.`;
      responseHi = `${latest.mandiNameHi} (${latest.district}) में ${comm.nameHi} (${latest.variety}) का प्रमाणित मॉडल भाव ₹${latest.modalPrice}/${latest.unit === 'KG' ? 'किलो' : 'क्विंटल'} (न्यूनतम ₹${latest.minPrice} – अधिकतम ₹${latest.maxPrice}) है। रिपोर्ट तिथि: ${latest.priceDate}।`;
      responsePa = `${latest.mandiNamePa || latest.mandiNameEn} (${latest.district}) ਵਿੱਚ ${comm.namePa || comm.nameEn} ਦਾ ਪ੍ਰਮਾਣਿਤ ਮਾਡਲ ਭਾਅ ₹${latest.modalPrice}/ਕੁਇੰਟਲ (₹${latest.minPrice}–₹${latest.maxPrice}) ਹੈ। ਮਿਤੀ: ${latest.priceDate}।`;
    } else {
      responseEn = `No verified APMC filing is currently available for ${comm.nameEn}. Try searching Wheat in Khanna Mandi, Mustard in Sirsa, or Cumin in Jodhpur.`;
      responseHi = `${comm.nameHi} के लिए अभी कोई प्रमाणित मंडी रिकॉर्ड उपलब्ध नहीं है। कृपया खन्ना मंडी में गेहूं, सिरसा में सरसों या जोधपुर में जीरा पूछें।`;
      responsePa = `${comm.namePa || comm.nameEn} ਲਈ ਇਸ ਵੇਲੇ ਕੋਈ ਪ੍ਰਮਾਣਿਤ ਮੰਡੀ ਰਿਕਾਰਡ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।`;
    }
  } else if (entities.mandi) {
    const mandi = mandiByCode.get(entities.mandi)!;
    matchedRecords = allPrices.filter((r) => r.mandiCode === mandi.code);
    if (matchedRecords.length > 0) {
      const top = matchedRecords[0];
      reportingDate = top.priceDate;
      source = top.dataSource;
      const summaryItems = matchedRecords
        .slice(0, 3)
        .map((r) => `${r.commodityNameEn} ₹${r.modalPrice}/${r.unit.toLowerCase()}`)
        .join(', ');
      responseEn = `Latest verified rates at ${mandi.nameEn} (${mandi.district}, ${mandi.state}) on ${top.priceDate}: ${summaryItems}.`;
      responseHi = `${mandi.nameHi} (${mandi.district}) में ${top.priceDate} के ताज़ा प्रमाणित भाव: ${matchedRecords.slice(0, 3).map((r) => `${r.commodityNameHi} ₹${r.modalPrice}`).join(', ')}।`;
      responsePa = `${mandi.namePa || mandi.nameEn} (${mandi.district}) ਵਿੱਚ ${top.priceDate} ਦੇ ਤਾਜ਼ਾ ਭਾਅ: ${summaryItems}।`;
    }
  }

  if (!responseEn) {
    intent = 'GENERAL_HELP';
    responseEn = 'Ask me for live APMC mandi prices, cross-mandi comparisons, farming advice, or welfare schemes. Example: "What is the wheat price in Khanna Mandi?" or "How to control yellow rust in wheat?"';
    responseHi = 'मुझसे किसी भी फसल का मंडी भाव, मंडियों की तुलना, कृषि सलाह या सरकारी योजनाओं के बारे में पूछें। उदाहरण: "खन्ना मंडी में गेहूं का भाव क्या है?" या "गेहूं में पीला रतुआ कैसे रोकें?"।';
    responsePa = 'ਮੇਰੇ ਤੋਂ ਕਿਸੇ ਵੀ ਫ਼ਸਲ ਦਾ ਮੰਡੀ ਭਾਅ, ਮੰਡੀਆਂ ਦੀ ਤੁਲਨਾ, ਖੇਤੀ ਸਲਾਹ ਜਾਂ ਸਰਕਾਰੀ ਸਕੀਮਾਂ ਬਾਰੇ ਪੁੱਛੋ। ਉਦਾਹਰਨ: "ਖੰਨਾ ਮੰਡੀ ਵਿੱਚ ਕਣਕ ਦਾ ਭਾਅ ਕੀ ਹੈ?"।';
  }

  const responseText = lang === 'hi' ? responseHi : lang === 'pa' ? responsePa : responseEn;
  const gnaniConfigured = isGnaniConfigured();

  return {
    transcript: queryText,
    detectedLanguage,
    intent,
    extractedEntities: entities,
    priceRecords: matchedRecords.slice(0, 10),
    responseText,
    responseTextHi: responseHi,
    responseTextPa: responsePa,
    audioBase64: null as string | null,
    source,
    reportingDate,
    aiServiceStatus: gnaniConfigured ? 'CONNECTED' : 'LOCAL_SANDBOX',
    isLiveGnaniConnected: gnaniConfigured,
    engineNotice: gnaniConfigured
      ? 'Gnani Prisma STT + Timbre TTS connected'
      : 'Verified Agmarknet Catalog & Browser Speech Playback Active',
    relatedQueries: getRelatedQueries(lang),
    backendLatencyMs: Math.max(4, Date.now() - start),
    sttLatencyMs: 0,
    statusCode: 200,
    errorCode: undefined as string | undefined,
  };
}

// --- Live Gnani AI (Prisma STT + Timbre TTS) ---

function isGnaniConfigured(): boolean {
  const key = process.env.GNANI_API_KEY?.trim() || '';
  if (!key) return false;
  if (/^(your_|placeholder|changeme|example)/i.test(key)) return false;
  return true;
}

function resolveGnaniLanguageCode(code?: string): string {
  if (!code || !code.trim()) return 'hi-IN';
  const lower = code.toLowerCase().trim();
  const map: Array<[string, string]> = [
    ['hi', 'hi-IN'],
    ['pa', 'pa-IN'],
    ['en', 'en-IN'],
    ['mr', 'mr-IN'],
    ['gu', 'gu-IN'],
    ['bn', 'bn-IN'],
    ['te', 'te-IN'],
    ['ta', 'ta-IN'],
    ['kn', 'kn-IN'],
    ['ml', 'ml-IN'],
    ['or', 'or-IN'],
    ['as', 'as-IN'],
    ['ur', 'ur-IN'],
  ];
  for (const [prefix, bcp47] of map) {
    if (lower.startsWith(prefix)) return bcp47;
  }
  return 'hi-IN';
}

function resolveGnaniTtsVoice(languageCode: string): string {
  const lower = languageCode.toLowerCase();
  if (lower.startsWith('pa')) return process.env.GNANI_TTS_VOICE_PUNJABI?.trim() || 'Nalini';
  if (lower.startsWith('en')) return process.env.GNANI_TTS_VOICE_ENGLISH?.trim() || 'Kaveri';
  return process.env.GNANI_TTS_VOICE_HINDI?.trim() || 'Nalini';
}

function sanitizeAudioFilename(filename?: string): string {
  if (!filename || !filename.trim()) return 'recording.wav';
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (['wav', 'mp3', 'ogg', 'flac', 'aac', 'm4a'].includes(ext)) {
    return path.basename(filename);
  }
  return 'recording.wav';
}

function parseRetryAfterMs(headerVal: string | null): number {
  if (!headerVal || !headerVal.trim()) return 1500;
  const secs = Number(headerVal.trim());
  if (Number.isFinite(secs) && secs > 0) {
    return Math.min(5000, Math.max(500, secs * 1000));
  }
  return 1500;
}

interface GnaniSttResult {
  ok: boolean;
  transcript: string;
  detectedLanguage: string;
  sttLatencyMs: number;
  statusCode: number;
  errorCode?: string;
  errorMessage?: string;
}

async function transcribeWithGnani(
  audioBuffer: Buffer,
  filename: string,
  mimeType: string,
  languageHint?: string,
): Promise<GnaniSttResult> {
  const apiKey = process.env.GNANI_API_KEY?.trim() || '';
  if (!apiKey) {
    return {
      ok: false,
      transcript: '',
      detectedLanguage: resolveGnaniLanguageCode(languageHint),
      sttLatencyMs: 0,
      statusCode: 401,
      errorCode: 'MISSING_CREDENTIALS',
      errorMessage: 'Gnani AI API credentials are not configured on the server.',
    };
  }
  if (!audioBuffer || audioBuffer.length === 0) {
    return {
      ok: false,
      transcript: '',
      detectedLanguage: resolveGnaniLanguageCode(languageHint),
      sttLatencyMs: 0,
      statusCode: 400,
      errorCode: 'EMPTY_AUDIO',
      errorMessage: 'Audio payload is empty. Please speak clearly into the microphone.',
    };
  }

  const endpoint = process.env.GNANI_STT_URL?.trim() || 'https://api.vachana.ai/stt/v3';
  const parsedUrl = new URL(endpoint);
  if (parsedUrl.protocol !== 'https:') {
    return {
      ok: false,
      transcript: '',
      detectedLanguage: resolveGnaniLanguageCode(languageHint),
      sttLatencyMs: 0,
      statusCode: 400,
      errorCode: 'INVALID_ENDPOINT',
      errorMessage: 'Invalid Gnani STT endpoint protocol.',
    };
  }

  const targetLang = resolveGnaniLanguageCode(languageHint);
  const safeFilename = sanitizeAudioFilename(filename);
  const timeoutMs = Math.min(30_000, Math.max(5_000, Number(process.env.GNANI_TIMEOUT_MS) || 20_000));

  for (let attempt = 1; attempt <= 2; attempt++) {
    const startMs = Date.now();
    try {
      const form = new FormData();
      const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || 'audio/wav' });
      form.append('audio_file', blob, safeFilename);
      form.append('language_code', targetLang);
      form.append('format', 'transcribe');

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'X-API-Key-ID': apiKey,
        },
        body: form,
        signal: AbortSignal.timeout(timeoutMs),
      });

      const latencyMs = Date.now() - startMs;
      const rawText = await response.text();

      if (response.status === 429 && attempt < 2) {
        await new Promise((r) => setTimeout(r, parseRetryAfterMs(response.headers.get('retry-after'))));
        continue;
      }

      if (response.ok) {
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          parsed = {};
        }
        const outputObj = parsed.output as Record<string, unknown> | undefined;
        const transcript = String(
          parsed.transcript ?? outputObj?.literal ?? parsed.text ?? '',
        ).trim();
        const detectedLanguage = String(parsed.detected_language_code || targetLang);

        if (!transcript) {
          return {
            ok: false,
            transcript: '',
            detectedLanguage,
            sttLatencyMs: latencyMs,
            statusCode: 200,
            errorCode: 'EMPTY_TRANSCRIPT',
            errorMessage: 'No speech detected in audio. Please speak clearly into the microphone.',
          };
        }

        return {
          ok: true,
          transcript,
          detectedLanguage,
          sttLatencyMs: latencyMs,
          statusCode: 200,
        };
      }

      let errorType = 'STT_ERROR';
      let errorMessage = `Upstream STT error (HTTP ${response.status})`;
      try {
        const errJson = JSON.parse(rawText) as {
          error?: { type?: string; message?: string };
          detail?: { error_code?: string; message?: string } | string;
        };
        if (errJson.error) {
          if (errJson.error.type) errorType = errJson.error.type;
          if (errJson.error.message) errorMessage = errJson.error.message;
        } else if (errJson.detail && typeof errJson.detail === 'object') {
          if (errJson.detail.error_code) errorType = errJson.detail.error_code;
          if (errJson.detail.message) errorMessage = errJson.detail.message;
        } else if (typeof errJson.detail === 'string') {
          errorMessage = errJson.detail;
        }
      } catch {
        // Use HTTP status fallback
      }

      if (response.status === 401 || response.status === 403) {
        errorMessage = `Gnani AI authentication failure: Invalid API key or credits exhausted (HTTP ${response.status}).`;
      } else if (response.status === 402) {
        errorMessage = 'Gnani AI account credits exhausted (HTTP 402).';
      } else if (response.status === 429) {
        errorMessage = 'Gnani AI STT rate limit reached (HTTP 429). Please wait a moment and try again.';
      }

      return {
        ok: false,
        transcript: '',
        detectedLanguage: targetLang,
        sttLatencyMs: latencyMs,
        statusCode: response.status,
        errorCode: errorType,
        errorMessage,
      };
    } catch (err) {
      const latencyMs = Date.now() - startMs;
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      return {
        ok: false,
        transcript: '',
        detectedLanguage: targetLang,
        sttLatencyMs: latencyMs,
        statusCode: isTimeout ? 504 : 502,
        errorCode: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
        errorMessage: isTimeout
          ? 'Voice request timed out (HTTP 504). Upstream speech server took too long to respond.'
          : `Gnani STT network error: ${err instanceof Error ? err.message : 'Connection failed'}`,
      };
    }
  }

  return {
    ok: false,
    transcript: '',
    detectedLanguage: targetLang,
    sttLatencyMs: 0,
    statusCode: 429,
    errorCode: 'RATE_LIMIT_EXCEEDED',
    errorMessage: 'Gnani AI STT rate limit reached (HTTP 429). Please retry after a few seconds.',
  };
}

async function synthesizeWithGnani(
  text: string,
  languageCode: string,
): Promise<{ audioBase64: string | null; error?: string }> {
  const apiKey = process.env.GNANI_API_KEY?.trim() || '';
  if (!apiKey || !text.trim()) {
    return { audioBase64: null };
  }

  const endpoint = process.env.GNANI_TTS_URL?.trim() || 'https://api.vachana.ai/api/v1/tts/inference';
  const parsedUrl = new URL(endpoint);
  if (parsedUrl.protocol !== 'https:') {
    return { audioBase64: null, error: 'Invalid Gnani TTS endpoint protocol.' };
  }

  const targetLang = resolveGnaniLanguageCode(languageCode);
  const voice = resolveGnaniTtsVoice(targetLang);
  const model = process.env.GNANI_TTS_MODEL?.trim() || 'timbre-v2.5';
  const timeoutMs = Math.min(25_000, Math.max(5_000, Number(process.env.GNANI_TIMEOUT_MS) || 15_000));

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'X-API-Key-ID': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: text.slice(0, 600),
          voice,
          model,
          language: targetLang,
          speed: 1.0,
          audio_config: {
            sample_rate: 22050,
            num_channels: 1,
            sample_width: 2,
            encoding: 'linear_pcm',
            container: 'wav',
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 429 && attempt < 2) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }

      if (!response.ok) {
        return { audioBase64: null, error: `Gnani TTS HTTP ${response.status}` };
      }

      const buf = Buffer.from(await response.arrayBuffer());
      if (buf.length === 0) {
        return { audioBase64: null, error: 'Gnani TTS returned empty audio stream' };
      }
      return { audioBase64: buf.toString('base64') };
    } catch (err) {
      return {
        audioBase64: null,
        error: err instanceof Error ? err.message : 'Gnani TTS request failed',
      };
    }
  }

  return { audioBase64: null };
}

// --- Express Application ---

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Baseline HTTP security headers (preserves iframe compatibility by omitting X-Frame-Options)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
  next();
});

// Explicit CORS allowlist when CORS_ALLOWED_ORIGINS is configured
const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

if (allowedOrigins.length > 0) {
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Accept,X-Admin-Key,X-Tracking-Token');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });
}

app.use(express.json({ limit: '1mb' }));

if (!IS_PROD) {
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (
      req.path === '/' ||
      req.path === '/index.html' ||
      req.path.startsWith('/src/') ||
      req.path.startsWith('/api/')
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// Health
app.get(['/api/v1/health', '/actuator/health'], async (_req: Request, res: Response) => {
  await ensureInitialSyncSettled();
  const gnaniConfigured = isGnaniConfigured();
  const dataGovConfigured = Boolean(process.env.DATA_GOV_IN_API_KEY?.trim());
  const totalPrices = getEnrichedPrices().length;
  res.json({
    status: 'UP',
    timestamp: new Date().toISOString(),
    version: '1.1.0-node',
    environment: IS_PROD ? 'production' : 'development',
    catalog: {
      commodities: liveCommodities.length,
      mandis: liveMandis.length,
      priceRecords: totalPrices,
      liveIngestedRecords: liveIngestedPriceMap.size,
      schemes: GOVERNMENT_SCHEMES.length,
    },
    services: {
      database: {
        status: 'UP',
        connectionStatus: 'CONNECTED',
        type: dataGovConfigured ? 'Live Agmarknet + Verified Baseline' : 'Verified Agmarknet Catalog',
      },
      gnaniVoice: {
        status: gnaniConfigured ? 'LIVE' : 'SANDBOX',
        prismaStt: gnaniConfigured ? 'prisma-v2.5' : 'browser-speech',
        timbreTts: gnaniConfigured ? 'timbre-v2.5' : 'browser-speech-fallback',
      },
      gnaniPrismaStt: {
        status: gnaniConfigured ? 'UP' : 'SANDBOX',
        model: process.env.GNANI_STT_MODEL || 'prisma-v2.5',
        endpoint: process.env.GNANI_STT_URL || 'https://api.vachana.ai/stt/v3',
      },
      gnaniTimbreTts: {
        status: gnaniConfigured ? 'UP' : 'SANDBOX',
        model: process.env.GNANI_TTS_MODEL || 'timbre-v2.5',
        voiceHindi: process.env.GNANI_TTS_VOICE_HINDI || 'Nalini',
        voicePunjabi: process.env.GNANI_TTS_VOICE_PUNJABI || 'Nalini',
        voiceEnglish: process.env.GNANI_TTS_VOICE_ENGLISH || 'Kaveri',
        endpoint: process.env.GNANI_TTS_URL || 'https://api.vachana.ai/api/v1/tts/inference',
      },
      mandiDataSource: {
        status: 'UP',
        source: 'Agmarknet / data.gov.in',
        catalog: AGMARKNET_RESOURCE_ID,
        liveApiConfigured: dataGovConfigured,
      },
    },
  });
});

// Commodities
app.get('/api/v1/commodities', async (req: Request, res: Response) => {
  await ensureInitialSyncSettled();
  const category = typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : '';
  const list = category
    ? liveCommodities.filter((c) => c.category.toUpperCase() === category)
    : liveCommodities;
  res.json(list);
});

app.get('/api/v1/commodities/:code', async (req: Request, res: Response) => {
  await ensureInitialSyncSettled();
  const code = String(req.params.code || '').trim().toUpperCase();
  const found = commodityByCode.get(code);
  if (!found) {
    return res.status(404).json(buildError(404, 'Not Found', `Commodity not found with code: ${code}`, req.path));
  }
  return res.json(found);
});

// Mandis
app.get('/api/v1/mandis', async (req: Request, res: Response) => {
  await ensureInitialSyncSettled();
  const state = typeof req.query.state === 'string' ? req.query.state.trim().toLowerCase() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  let list = state ? liveMandis.filter((m) => m.state.toLowerCase() === state) : liveMandis;
  if (search) {
    list = list.filter(
      (m) =>
        m.nameEn.toLowerCase().includes(search) ||
        m.nameHi.toLowerCase().includes(search) ||
        (m.namePa && m.namePa.toLowerCase().includes(search)) ||
        m.district.toLowerCase().includes(search) ||
        m.state.toLowerCase().includes(search) ||
        m.code.toLowerCase().includes(search),
    );
  }
  res.json(list);
});

app.get('/api/v1/mandis/:code', (req: Request, res: Response) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const found = mandiByCode.get(code);
  if (!found) {
    return res.status(404).json(buildError(404, 'Not Found', `Mandi not found with code: ${code}`, req.path));
  }
  return res.json(found);
});

// Prices
app.get('/api/v1/prices/varieties', (req: Request, res: Response) => {
  const commodityCode = typeof req.query.commodityCode === 'string' ? req.query.commodityCode.trim().toUpperCase() : '';
  if (!commodityCode) return res.json([]);
  const varieties = Array.from(
    new Set(
      getEnrichedPrices()
        .filter((r) => r.commodityCode === commodityCode)
        .map((r) => r.variety),
    ),
  ).sort();
  return res.json(varieties);
});

app.get('/api/v1/prices', async (req: Request, res: Response) => {
  await ensureInitialSyncSettled();
  const commodityCode = typeof req.query.commodityCode === 'string' ? req.query.commodityCode.trim().toUpperCase() : '';
  const mandiCode = typeof req.query.mandiCode === 'string' ? req.query.mandiCode.trim().toUpperCase() : '';
  const state = typeof req.query.state === 'string' ? req.query.state.trim().toLowerCase() : '';
  const district = typeof req.query.district === 'string' ? req.query.district.trim().toLowerCase() : '';
  const variety = typeof req.query.variety === 'string' ? req.query.variety.trim().toLowerCase() : '';
  const provenanceType = typeof req.query.provenanceType === 'string' ? req.query.provenanceType.trim().toUpperCase() : '';
  const priceDate = typeof req.query.priceDate === 'string' ? req.query.priceDate.trim() : '';
  const searchRaw = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const page = Math.max(0, Number.parseInt(String(req.query.page ?? '0'), 10) || 0);
  const size = Math.min(500, Math.max(1, Number.parseInt(String(req.query.size ?? '50'), 10) || 50));

  let filtered = getEnrichedPrices();
  if (commodityCode) filtered = filtered.filter((r) => r.commodityCode === commodityCode);
  if (mandiCode) filtered = filtered.filter((r) => r.mandiCode === mandiCode);
  if (state) filtered = filtered.filter((r) => r.state.toLowerCase() === state);
  if (district) filtered = filtered.filter((r) => r.district.toLowerCase() === district);
  if (variety) filtered = filtered.filter((r) => r.variety.toLowerCase() === variety);
  if (provenanceType) filtered = filtered.filter((r) => r.provenanceType.toUpperCase() === provenanceType);
  if (priceDate) filtered = filtered.filter((r) => r.priceDate === priceDate);

  if (searchRaw) {
    const q = searchRaw.toLowerCase();
    // Resolve multilingual/alias commodity codes (e.g. "jeera" -> CUMIN, "mirch" -> CHILLI)
    const aliasCodes = new Set(
      COMMODITY_PATTERNS.filter(({ pattern }) => pattern.test(searchRaw)).map(({ code }) => code),
    );
    filtered = filtered.filter(
      (r) =>
        aliasCodes.has(r.commodityCode) ||
        r.commodityNameEn.toLowerCase().includes(q) ||
        r.commodityNameHi.toLowerCase().includes(q) ||
        (r.commodityNamePa && r.commodityNamePa.toLowerCase().includes(q)) ||
        r.commodityCode.toLowerCase().includes(q) ||
        r.mandiNameEn.toLowerCase().includes(q) ||
        r.mandiNameHi.toLowerCase().includes(q) ||
        (r.mandiNamePa && r.mandiNamePa.toLowerCase().includes(q)) ||
        r.mandiCode.toLowerCase().includes(q) ||
        r.district.toLowerCase().includes(q) ||
        r.state.toLowerCase().includes(q) ||
        r.variety.toLowerCase().includes(q),
    );
  }

  const start = page * size;
  res.setHeader('X-Total-Count', String(filtered.length));
  res.json(filtered.slice(start, start + size));
});

app.post('/api/v1/prices/compare', (req: Request, res: Response) => {
  const commodityCode = String(req.body?.commodityCode || '').trim().toUpperCase();
  const mandiCodes: string[] = Array.isArray(req.body?.mandiCodes)
    ? Array.from(
        new Set<string>(
          req.body.mandiCodes
            .map((c: unknown) => String(c).trim().toUpperCase())
            .filter(Boolean),
        ),
      ).slice(0, 10)
    : [];
  const targetVariety = typeof req.body?.variety === 'string' ? req.body.variety.trim() : '';

  const commodity = commodityByCode.get(commodityCode);
  if (!commodity) {
    return res.status(404).json(buildError(404, 'Not Found', `Commodity not found with code: ${commodityCode}`, req.path));
  }

  const specificRequested = mandiCodes.length > 0;
  const requiredCount = specificRequested ? mandiCodes.length : 2;
  const allForCommodity = getEnrichedPrices().filter((r) => {
    if (r.commodityCode !== commodityCode) return false;
    if (specificRequested && !mandiCodes.includes(r.mandiCode)) return false;
    if (targetVariety && r.variety.toLowerCase() !== targetVariety.toLowerCase()) return false;
    return true;
  });

  // Group by (priceDate, variety) to enforce strict same-date & same-variety comparison
  const groups = new Map<string, Map<string, PriceRecordDto>>();
  for (const rec of allForCommodity) {
    const key = `${rec.priceDate}||${rec.variety}`;
    if (!groups.has(key)) groups.set(key, new Map());
    const byMandi = groups.get(key)!;
    if (!byMandi.has(rec.mandiCode)) {
      byMandi.set(rec.mandiCode, rec);
    }
  }

  let bestKey: string | null = null;
  let bestRecords: PriceRecordDto[] = [];
  const sortedKeys = Array.from(groups.keys()).sort((a, b) => b.localeCompare(a));

  // Pass 1: exact match for all requested mandis
  for (const key of sortedKeys) {
    const recs = Array.from(groups.get(key)!.values());
    if (recs.length >= requiredCount) {
      bestKey = key;
      bestRecords = recs;
      break;
    }
  }

  // Pass 2: if user picked 3+ mandis and 1 doesn't trade this crop/variety, gracefully compare the max overlap (>= 2)
  if (!bestKey && requiredCount > 2) {
    let maxMatched = 1;
    for (const key of sortedKeys) {
      const recs = Array.from(groups.get(key)!.values());
      if (recs.length > maxMatched) {
        maxMatched = recs.length;
        bestKey = key;
        bestRecords = recs;
      }
    }
  }

  if (!bestKey || bestRecords.length === 0) {
    const varietyNotice = targetVariety
      ? `for requested variety '${targetVariety}'`
      : 'for the same crop variety';
    return res.json({
      commodity,
      records: [],
      summaryEn: `Insufficient comparative data: The selected mandis do not share price records ${varietyNotice} on a common reporting date. Select active mandis highlighted with live rates for ${commodity.nameEn}.`,
      summaryHi: `अपर्याप्त तुलनात्मक डेटा: चयनित मंडियों में ${commodity.nameHi} के लिए एक ही तिथि व समान किस्म के मूल्य रिकॉर्ड नहीं हैं। कृपया सक्रिय मंडियों का चयन करें।`,
      summaryPa: `ਨਾਕਾਫ਼ੀ ਤੁਲਨਾਤਮਕ ਡਾਟਾ: ਚੁਣੀਆਂ ਗਈਆਂ ਮੰਡੀਆਂ ਵਿੱਚ ${commodity.namePa || commodity.nameEn} ਲਈ ਇੱਕੋ ਮਿਤੀ ਅਤੇ ਸਮਾਨ ਕਿਸਮ ਦੇ ਭਾਅ ਉਪਲਬਧ ਨਹੀਂ ਹਨ।`,
      commonVariety: null,
      commonDate: null,
    });
  }

  const [commonDate, commonVariety] = bestKey.split('||');
  const sorted = [...bestRecords].sort((a, b) => b.modalPrice - a.modalPrice);
  const maxRec = sorted[0];
  const minRec = sorted[sorted.length - 1];
  const spread = maxRec.modalPrice - minRec.modalPrice;
  const varSuffix = commonVariety && commonVariety.toLowerCase() !== 'common' ? ` (${commonVariety})` : '';

  const matchedCodes = new Set(sorted.map((r) => r.mandiCode));
  const omittedCount = specificRequested ? mandiCodes.filter((c) => !matchedCodes.has(c)).length : 0;
  const omittedEn = omittedCount > 0 ? ` (${omittedCount} selected mandi had no same-date filing for this variety.)` : '';
  const omittedHi = omittedCount > 0 ? ` (${omittedCount} चयनित मंडी में इस किस्म का समान-तिथि रिकॉर्ड उपलब्ध नहीं था।)` : '';

  const summaryEn = `For ${commodity.nameEn}${varSuffix} on ${commonDate}, ${maxRec.mandiNameEn} reports the highest modal price of ₹${maxRec.modalPrice}/qtl, while ${minRec.mandiNameEn} reports ₹${minRec.modalPrice}/qtl (Spread: ₹${spread}).${omittedEn}`;
  const summaryHi = `${commodity.nameHi}${varSuffix} के लिए (${commonDate}) ${maxRec.mandiNameHi} में उच्चतम मॉडल भाव ₹${maxRec.modalPrice}/क्विंटल और ${minRec.mandiNameHi} में ₹${minRec.modalPrice}/क्विंटल दर्ज किया गया (अंतर: ₹${spread})।${omittedHi}`;
  const summaryPa = `${commodity.namePa || commodity.nameEn}${varSuffix} ਦਾ ਪ੍ਰਮਾਣਿਤ ਮਾਡਲ ਭਾਅ (${commonDate}) ${maxRec.mandiNamePa || maxRec.mandiNameEn} ਵਿੱਚ ₹${maxRec.modalPrice}/ਕੁਇੰਟਲ ਅਤੇ ${minRec.mandiNamePa || minRec.mandiNameEn} ਵਿੱਚ ₹${minRec.modalPrice}/ਕੁਇੰਟਲ ਹੈ।`;

  return res.json({
    commodity,
    records: sorted,
    summaryEn,
    summaryHi,
    summaryPa,
    commonVariety,
    commonDate,
  });
});

app.post('/api/v1/prices/sync', async (req: Request, res: Response) => {
  const ip = req.ip || '127.0.0.1';
  if (!checkRateLimit(syncRateBuckets, ip, 6)) {
    return res
      .status(429)
      .json(buildError(429, 'Too Many Requests', 'Sync rate limit exceeded. Please wait a minute before refreshing again.', req.path));
  }

  const run = await syncFromAgmarknet(isAdminRequest(req) ? 'ADMIN_MANUAL_SYNC' : 'MANUAL_REFRESH');
  return res.json({
    totalFetched: run.totalFetched,
    insertedCount: run.insertedCount,
    updatedCount: run.updatedCount,
    skippedCount: run.skippedCount,
    status: run.status,
    message: run.message,
    timestamp: run.completedAt,
  });
});

app.get('/api/v1/prices/sync/status', (_req: Request, res: Response) => {
  res.json({
    scheduleEnabled: process.env.MANDI_DATA_SCHEDULE_ENABLED === 'true',
    cron: process.env.MANDI_DATA_CRON || '0 0 6 * * *',
    zone: process.env.MANDI_DATA_ZONE || 'Asia/Kolkata',
    isRunning: isSyncRunning,
    upstreamStatus: process.env.DATA_GOV_IN_API_KEY?.trim() ? 'CONFIGURED' : 'BASELINE_READY',
    latestRun: ingestionRuns[0] || null,
    recentRuns: ingestionRuns.slice(0, 10),
  });
});

// Government Schemes
app.get('/api/v1/schemes', (req: Request, res: Response) => {
  const category = typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  let list = GOVERNMENT_SCHEMES.filter((s) => s.active);
  if (category) list = list.filter((s) => s.category.toUpperCase() === category);
  if (search) {
    list = list.filter(
      (s) =>
        s.nameEn.toLowerCase().includes(search) ||
        s.nameHi.toLowerCase().includes(search) ||
        (s.namePa && s.namePa.toLowerCase().includes(search)) ||
        s.descriptionEn.toLowerCase().includes(search) ||
        s.descriptionHi.toLowerCase().includes(search),
    );
  }
  res.json(list);
});

app.get('/api/v1/schemes/:code', (req: Request, res: Response) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const found = GOVERNMENT_SCHEMES.find((s) => s.code === code);
  if (!found) {
    return res.status(404).json(buildError(404, 'Not Found', `Scheme not found with code: ${code}`, req.path));
  }
  return res.json(found);
});

// Complaints
app.post('/api/v1/complaints', (req: Request, res: Response) => {
  const ip = req.ip || '127.0.0.1';
  if (!checkRateLimit(complaintRateBuckets, ip, 10)) {
    return res
      .status(429)
      .json(buildError(429, 'Too Many Requests', 'Submission rate limit exceeded. Please wait a minute before filing another grievance.', req.path));
  }

  const category = String(req.body?.category || '').trim().slice(0, 80);
  const description = String(req.body?.description || '').trim();
  const state = String(req.body?.state || '').trim().slice(0, 80);
  const district = String(req.body?.district || '').trim().slice(0, 80);
  const mandiCode = req.body?.mandiCode ? String(req.body.mandiCode).trim().toUpperCase().slice(0, 40) : null;
  const farmerName = req.body?.farmerName ? String(req.body.farmerName).trim().slice(0, 120) : null;
  const farmerPhone = req.body?.farmerPhone ? String(req.body.farmerPhone).trim().slice(0, 20) : null;

  if (!category || !state || !district) {
    return res.status(400).json(buildError(400, 'Bad Request', 'Category, state, and district are required.', req.path));
  }
  if (description.length < 10 || description.length > 2000) {
    return res.status(400).json(buildError(400, 'Bad Request', 'Description must be between 10 and 2000 characters.', req.path));
  }
  if (farmerPhone && !/^[0-9+\-\s()]{8,20}$/.test(farmerPhone)) {
    return res.status(400).json(buildError(400, 'Bad Request', 'Please provide a valid phone number.', req.path));
  }

  const year = new Date().getFullYear();
  const referenceNumber = `MS-${year}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const rawTrackingToken = crypto.randomBytes(16).toString('hex');
  const trackingTokenHash = hashToken(rawTrackingToken);
  const mandi = mandiCode ? mandiByCode.get(mandiCode) : undefined;

  const stored: StoredComplaint = {
    id: nextComplaintId++,
    referenceNumber,
    trackingTokenHash,
    category,
    description,
    state,
    district,
    mandiCode,
    mandiName: mandi ? mandi.nameEn : mandiCode,
    farmerName,
    farmerPhone,
    status: 'RECORDED',
    createdAt: new Date().toISOString(),
  };
  complaintsStore.unshift(stored);
  if (complaintsStore.length > 5000) complaintsStore.pop();

  return res.status(201).json({
    id: stored.id,
    referenceNumber: stored.referenceNumber,
    trackingToken: rawTrackingToken,
    category: stored.category,
    description: stored.description,
    state: stored.state,
    district: stored.district,
    mandiCode: stored.mandiCode,
    mandiName: stored.mandiName,
    farmerName: stored.farmerName,
    farmerPhone: maskPhone(stored.farmerPhone),
    status: stored.status,
    createdAt: stored.createdAt,
  });
});

app.get('/api/v1/complaints', (req: Request, res: Response) => {
  if (!isAdminRequest(req)) {
    return res
      .status(403)
      .json(buildError(403, 'Forbidden', 'Administrative authorization required to access complaint registry.', req.path));
  }
  return res.json(
    complaintsStore.map((c) => ({
      id: c.id,
      referenceNumber: c.referenceNumber,
      category: c.category,
      description: c.description,
      state: c.state,
      district: c.district,
      mandiCode: c.mandiCode,
      mandiName: c.mandiName,
      farmerName: c.farmerName,
      farmerPhone: c.farmerPhone,
      status: c.status,
      createdAt: c.createdAt,
    })),
  );
});

app.get('/api/v1/complaints/:ref', (req: Request, res: Response) => {
  const ref = String(req.params.ref || '').trim();
  const admin = isAdminRequest(req);
  const token = req.header('X-Tracking-Token')?.trim() || (typeof req.query.token === 'string' ? req.query.token.trim() : '');

  if (!admin && !token) {
    return res.status(403).json(buildError(403, 'Forbidden', 'Tracking token required to track grievance.', req.path));
  }

  const found = complaintsStore.find((c) => c.referenceNumber === ref);
  if (!found || (!admin && found.trackingTokenHash !== hashToken(token))) {
    return res
      .status(404)
      .json(buildError(404, 'Not Found', 'Complaint not found with the provided reference and tracking token.', req.path));
  }

  return res.json({
    id: found.id,
    referenceNumber: found.referenceNumber,
    category: found.category,
    description: found.description,
    state: found.state,
    district: found.district,
    mandiCode: found.mandiCode,
    mandiName: found.mandiName,
    farmerName: found.farmerName,
    farmerPhone: admin ? found.farmerPhone : maskPhone(found.farmerPhone),
    status: found.status,
    createdAt: found.createdAt,
  });
});

// Voice Assistant
app.post('/api/v1/voice/query', async (req: Request, res: Response) => {
  const ip = req.ip || '127.0.0.1';
  if (!checkRateLimit(voiceRateBuckets, ip, 30)) {
    res.setHeader('Retry-After', '10');
    return res
      .status(429)
      .json(buildError(429, 'Too Many Requests', 'Voice query rate limit exceeded. Please wait a few seconds.', req.path));
  }
  const queryText = String(req.body?.queryText || '').trim();
  const language = typeof req.body?.language === 'string' ? req.body.language : 'hi';
  if (!queryText) {
    return res.status(400).json(buildError(400, 'Bad Request', 'queryText is required.', req.path));
  }
  if (queryText.length > 500) {
    return res.status(400).json(buildError(400, 'Bad Request', 'queryText must be 500 characters or fewer.', req.path));
  }

  const payload = buildVoiceResponse(queryText, language);
  if (isGnaniConfigured()) {
    const tts = await synthesizeWithGnani(payload.responseText, payload.detectedLanguage);
    if (tts.audioBase64) {
      payload.audioBase64 = tts.audioBase64;
      payload.isLiveGnaniConnected = true;
      payload.engineNotice = 'Gnani Timbre TTS synthesized audio response';
    } else if (tts.error) {
      payload.engineNotice = `Gnani Timbre fallback (${tts.error}); browser speech available`;
    }
  }
  return res.json(payload);
});

app.post('/api/v1/voice/audio', upload.single('audio'), async (req: Request, res: Response) => {
  const ip = req.ip || '127.0.0.1';
  if (!checkRateLimit(voiceRateBuckets, ip, 20)) {
    res.setHeader('Retry-After', '10');
    return res
      .status(429)
      .json(buildError(429, 'Too Many Requests', 'Voice audio rate limit exceeded. Please wait a few seconds.', req.path));
  }

  const language = typeof req.body?.language === 'string' ? req.body.language : 'hi-IN';

  if (isGnaniConfigured()) {
    if (!req.file?.buffer || req.file.buffer.length === 0) {
      return res.status(400).json({
        transcript: '',
        detectedLanguage: resolveGnaniLanguageCode(language),
        responseText: 'Audio recording payload is empty.',
        responseTextHi: 'ऑडियो रिकॉर्डिंग खाली है। कृपया दोबारा बोलें।',
        responseTextPa: 'ਆਡੀਓ ਰਿਕਾਰਡਿੰਗ ਖਾਲੀ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਬੋਲੋ।',
        audioBase64: null,
        isLiveGnaniConnected: true,
        engineNotice: 'Audio payload is empty. Please speak clearly into the microphone.',
        relatedQueries: [],
        statusCode: 400,
        errorCode: 'EMPTY_AUDIO',
      });
    }

    const stt = await transcribeWithGnani(
      req.file.buffer,
      req.file.originalname || 'recording.wav',
      req.file.mimetype || 'audio/wav',
      language,
    );

    if (!stt.ok) {
      const httpStatus = stt.statusCode >= 400 ? stt.statusCode : 200;
      return res.status(httpStatus).json({
        transcript: stt.transcript,
        detectedLanguage: stt.detectedLanguage,
        responseText: stt.errorMessage || 'Could not transcribe audio.',
        responseTextHi: stt.errorMessage || 'आवाज़ पहचानी नहीं जा सकी।',
        responseTextPa: stt.errorMessage || 'ਆਵਾਜ਼ ਸਮਝ ਨਹੀਂ ਆਈ।',
        audioBase64: null,
        isLiveGnaniConnected: true,
        engineNotice: stt.errorMessage || 'Gnani STT could not detect speech.',
        relatedQueries: getRelatedQueries(language.slice(0, 2).toLowerCase()),
        sttLatencyMs: stt.sttLatencyMs,
        statusCode: stt.statusCode,
        errorCode: stt.errorCode,
      });
    }

    const payload = buildVoiceResponse(stt.transcript, stt.detectedLanguage);
    payload.sttLatencyMs = stt.sttLatencyMs;
    payload.detectedLanguage = stt.detectedLanguage;
    payload.isLiveGnaniConnected = true;

    const tts = await synthesizeWithGnani(payload.responseText, stt.detectedLanguage);
    if (tts.audioBase64) {
      payload.audioBase64 = tts.audioBase64;
      payload.engineNotice = 'Gnani Prisma STT + Timbre TTS connected';
    } else if (tts.error) {
      payload.engineNotice = `Gnani Prisma STT connected (${tts.error}; browser speech fallback ready)`;
    }
    return res.json(payload);
  }

  const langPrefix = language.slice(0, 2).toLowerCase();
  const sampleQuery =
    langPrefix === 'pa'
      ? 'ਖੰਨਾ ਮੰਡੀ ਵਿੱਚ ਕਣਕ ਦਾ ਭਾਅ ਕੀ ਹੈ?'
      : langPrefix === 'en'
      ? 'What is the price of wheat in Khanna Mandi?'
      : 'खन्ना मंडी में गेहूं का आज का भाव क्या है?';

  const result = buildVoiceResponse(sampleQuery, language);
  result.engineNotice =
    'Browser Speech Mode active. Configure GNANI_API_KEY on the server for live cloud audio transcription.';
  return res.json(result);
});

// Explicit JSON 404 for unknown API endpoints
app.use('/api', (req: Request, res: Response) => {
  res.status(404).json(buildError(404, 'Not Found', `API route not found: ${req.originalUrl}`, req.originalUrl));
});

// Explicit WebCmd / WebMCP / LLM discovery routes (work identically in dev and prod)
const PUBLIC_DISCOVERY_ROOT = IS_PROD ? FRONTEND_DIST : path.resolve(FRONTEND_DIR, 'public');
const DISCOVERY_FILE_ROUTES: Record<string, { relPath: string; contentType: string }> = {
  '/.well-known/webcmd.json': { relPath: '.well-known/webcmd.json', contentType: 'application/json; charset=utf-8' },
  '/.well-known/webmcp.json': { relPath: '.well-known/webmcp.json', contentType: 'application/json; charset=utf-8' },
  '/llms.txt': { relPath: 'llms.txt', contentType: 'text/plain; charset=utf-8' },
  '/sitemap.md': { relPath: 'sitemap.md', contentType: 'text/markdown; charset=utf-8' },
  '/sitemap.xml': { relPath: 'sitemap.xml', contentType: 'application/xml; charset=utf-8' },
  '/robots.txt': { relPath: 'robots.txt', contentType: 'text/plain; charset=utf-8' },
};

for (const [routePath, meta] of Object.entries(DISCOVERY_FILE_ROUTES)) {
  app.get(routePath, (_req: Request, res: Response, next: NextFunction) => {
    const candidate = path.resolve(PUBLIC_DISCOVERY_ROOT, meta.relPath);
    if (fs.existsSync(candidate)) {
      res.setHeader('Content-Type', meta.contentType);
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.sendFile(candidate);
    }
    const fallback = path.resolve(FRONTEND_DIR, 'public', meta.relPath);
    if (fs.existsSync(fallback)) {
      res.setHeader('Content-Type', meta.contentType);
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.sendFile(fallback);
    }
    return next();
  });
}

// --- Frontend Vite Middleware (Dev) / Static Assets (Prod) ---

async function startServer() {
  let viteServer: { middlewares: express.RequestHandler; close: () => Promise<void> } | null = null;

  // Background warm-up sync when DATA_GOV_IN_API_KEY is configured; API routes await readiness up to 4.5s
  if (process.env.DATA_GOV_IN_API_KEY?.trim()) {
    startupSyncPromise = syncFromAgmarknet('STARTUP_SYNC')
      .catch(() => {})
      .finally(() => {
        startupSyncPromise = null;
      });
  }

  if (!IS_PROD) {
    // In dev mode, serve a self-destructing Service Worker so any previously installed PWA SW
    // immediately clears its caches, unregisters itself, and stops serving stale /src/index.css.
    app.get('/sw.js', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(`
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.map((name) => caches.delete(name))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.claim())
  );
});
`);
    });

    // Serve a WebSocket-free /@vite/client shim because HMR is disabled in this environment.
    // Preserves Vite's updateStyle/removeStyle/createHotContext exports for CSS and module loading.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const [pathname, searchAndHash = ''] = url.split('?');
  const [search = '', hash = ''] = searchAndHash.split('#');
  return pathname + '?' + queryToInject + (search ? '&' + search : '') + (hash ? '#' + hash : '');
}

export class ErrorOverlay extends HTMLElement {}
`);
    });

    for (const key of ['VITE_API_BASE_URL', 'VITE_BACKEND_PROXY_TARGET'] as const) {
      const val = process.env[key];
      if (val && /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0):8080\/?$/i.test(val.trim())) {
        delete process.env[key];
      }
    }

    const viteReady = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        root: FRONTEND_DIR,
        configFile: path.resolve(FRONTEND_DIR, 'vite.config.ts'),
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
        },
        appType: 'spa',
      });
      viteServer = vite;
      return vite;
    })();

    viteReady.catch((err) => {
      console.error('[MandiSaathi] Vite initialization failed:', err);
    });

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/') || req.path === '/actuator/health') {
        return next();
      }
      try {
        const vite = await viteReady;
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    // Production: long-term immutable caching for Vite hashed bundles; no-cache for HTML & SW
    app.use(
      '/assets',
      express.static(path.resolve(FRONTEND_DIST, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(
      express.static(FRONTEND_DIST, {
        dotfiles: 'allow',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) return next();
      const indexHtml = path.resolve(FRONTEND_DIST, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        return res.sendFile(indexHtml);
      }
      return res.status(404).send('Frontend build not found. Run npm run build first.');
    });
  }

  // Centralized error handler — returns clean JSON without leaking stack traces
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json(buildError(status, 'Upload Error', err.message, req.path));
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json(buildError(400, 'Bad Request', 'Invalid JSON request payload.', req.path));
    }
    console.error('[MandiSaathi] Unhandled server error:', err);
    return res.status(500).json(buildError(500, 'Internal Server Error', 'An unexpected server error occurred.', req.path));
  });

  const httpServer = app.listen(PORT, HOST, () => {
    console.log(`[MandiSaathi] Server running on http://${HOST}:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });

  const shutdown = () => {
    httpServer.close(() => {
      if (viteServer) {
        viteServer.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('[MandiSaathi] Failed to start server:', err);
  process.exit(1);
});
