export interface AgmarknetRawRow {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  variety?: string;
  arrival_date?: string;
  arrival_quantity?: string | number;
  unit?: string;
  min_price?: string | number;
  max_price?: string | number;
  modal_price?: string | number;
}

export interface NormalizedAgmarknetRow {
  state: string;
  district: string;
  market: string;
  commodityRaw: string;
  variety: string;
  priceDate: string;
  minPrice: number;
  maxPrice: number;
  modalPrice: number;
  arrivalQuantity: number | null;
  unit: 'QUINTAL' | 'KG' | 'TONNE';
  sourceUrl: string;
}

export const AGMARKNET_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
export const AGMARKNET_BASE_URL = `https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}`;
export const AGMARKNET_PUBLIC_SOURCE_URL = `https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}`;

export function parseAgmarknetDate(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    const day = Number(d);
    const month = Number(m);
    const year = Number(y);
    if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) return null;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) return trimmed;
  return null;
}

export function normalizePriceUnit(rawUnit?: string): 'QUINTAL' | 'KG' | 'TONNE' {
  const u = (rawUnit || '').trim().toUpperCase();
  if (u === 'KG' || u.includes('KILOGRAM')) return 'KG';
  if (u === 'TON' || u === 'MT' || u.includes('TONNE')) return 'TONNE';
  return 'QUINTAL';
}

export function validateAndNormalizeAgmarknetRow(
  row: AgmarknetRawRow,
): { ok: true; record: NormalizedAgmarknetRow } | { ok: false; reason: string } {
  const state = String(row.state || '').trim();
  const district = String(row.district || '').trim() || String(row.market || '').trim();
  const market = String(row.market || '').trim();
  const commodityRaw = String(row.commodity || '').trim();
  const variety = String(row.variety || 'Common').trim() || 'Common';
  const priceDate = parseAgmarknetDate(row.arrival_date);

  if (!state || !market || !commodityRaw || !priceDate) {
    return { ok: false, reason: 'MISSING_REQUIRED_IDENTITY_OR_DATE' };
  }

  const minRaw = Number(row.min_price);
  const modalRaw = Number(row.modal_price);
  const maxRaw = Number(row.max_price);

  if (!Number.isFinite(modalRaw) || modalRaw <= 0 || modalRaw > 1_000_000) {
    return { ok: false, reason: 'INVALID_MODAL_PRICE' };
  }

  const minPrice = Number.isFinite(minRaw) && minRaw > 0 ? Math.round(minRaw) : Math.round(modalRaw);
  const modalPrice = Math.round(modalRaw);
  const maxPrice = Number.isFinite(maxRaw) && maxRaw > 0 ? Math.round(maxRaw) : Math.round(modalRaw);

  if (minPrice > modalPrice || modalPrice > maxPrice) {
    return { ok: false, reason: 'PRICE_ORDER_INVARIANT_VIOLATED' };
  }

  let arrivalQuantity: number | null = null;
  if (row.arrival_quantity !== undefined && row.arrival_quantity !== null && String(row.arrival_quantity).trim() !== '') {
    const qty = Number(row.arrival_quantity);
    if (Number.isFinite(qty) && qty >= 0 && qty <= 1_000_000) {
      arrivalQuantity = Math.round(qty * 100) / 100;
    }
  }

  return {
    ok: true,
    record: {
      state,
      district,
      market,
      commodityRaw,
      variety: variety.slice(0, 80),
      priceDate,
      minPrice,
      modalPrice,
      maxPrice,
      arrivalQuantity,
      unit: normalizePriceUnit(row.unit),
      sourceUrl: AGMARKNET_PUBLIC_SOURCE_URL,
    },
  };
}

export async function fetchAgmarknetPage(
  apiKey: string,
  limit: number,
  offset: number,
  attempt = 0,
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

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MandiSaathi/1.2 (+https://data.gov.in)',
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    if (attempt < 2) {
      const jitter = Math.floor(Math.random() * 250);
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt) + jitter));
      return fetchAgmarknetPage(apiKey, limit, offset, attempt + 1);
    }
    throw err;
  }

  if ((response.status === 429 || response.status >= 500) && attempt < 2) {
    const retryAfterSec = Number(response.headers.get('retry-after') || '0');
    const jitter = Math.floor(Math.random() * 300);
    const delayMs =
      Number.isFinite(retryAfterSec) && retryAfterSec > 0
        ? Math.min(5000, retryAfterSec * 1000)
        : 1000 * Math.pow(2, attempt) + jitter;
    await new Promise((r) => setTimeout(r, delayMs));
    return fetchAgmarknetPage(apiKey, limit, offset, attempt + 1);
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
