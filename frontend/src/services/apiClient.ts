import {
  Commodity,
  HealthResponse,
  Mandi,
  PriceRecord,
  PriceComparison,
  SellingCalculatorInput,
  SellingCalculatorResult,
  DistrictWeatherPayload,
  WatchlistState,
  NotificationEvent,
  LanguageSupportInfo,
  GovernmentScheme,
  Complaint,
  ComplaintRequest,
  VoiceQueryResponse,
  IngestionSummary,
  SyncStatus,
  ApiError,
} from '../types';
import { getOptionalAuthHeaders } from '../lib/firebase';

const WATCHLIST_CLIENT_KEY = 'mandisaathi_watchlist_client_key';

function getOrCreateWatchlistClientKey(): string {
  if (typeof window === 'undefined') return 'ssr-watchlist-key';
  try {
    let key = localStorage.getItem(WATCHLIST_CLIENT_KEY) || '';
    if (!key || key.length < 12) {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(WATCHLIST_CLIENT_KEY, key);
    }
    return key;
  } catch {
    return 'local-client-key';
  }
}

export function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!configured) return '';

  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(configured, window.location.origin);
      const isLoopbackTarget =
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '0.0.0.0';
      if (isLoopbackTarget && parsed.host !== window.location.host) {
        return '';
      }
    } catch {
      return '';
    }
  }

  return configured;
}

const API_BASE_URL = resolveApiBaseUrl();

class ApiClientError extends Error {
  status: number;
  errorData?: ApiError;
  voiceResponse?: VoiceQueryResponse;

  constructor(status: number, message: string, errorData?: ApiError, voiceResponse?: VoiceQueryResponse) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.errorData = errorData;
    this.voiceResponse = voiceResponse;
  }
}

async function fetchJson<T>(
  endpoint: string,
  options: RequestInit & { attachAuth?: boolean; attachWatchlistKey?: boolean } = {},
): Promise<T> {
  const { attachAuth = false, attachWatchlistKey = false, ...fetchOpts } = options;
  const url = `${API_BASE_URL}${endpoint}`;
  const authHeaders = attachAuth ? await getOptionalAuthHeaders() : {};
  const watchlistHeaders: Record<string, string> = attachWatchlistKey
    ? { 'X-Watchlist-Key': getOrCreateWatchlistClientKey() }
    : {};

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...authHeaders,
    ...watchlistHeaders,
    ...(fetchOpts.headers as Record<string, string> | undefined),
  };

  try {
    const response = await fetch(url, {
      ...fetchOpts,
      headers,
    });

    if (!response.ok) {
      let errorData: ApiError | undefined;
      try {
        errorData = await response.json();
      } catch {
        // Non-JSON error body
      }
      const message = errorData?.message || `HTTP ${response.status}: ${response.statusText}`;
      throw new ApiClientError(response.status, message, errorData);
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError(0, 'Request cancelled by user.');
    }
    const message = err instanceof Error ? err.message : 'Network request failed';
    throw new ApiClientError(0, `Cannot connect to MandiSaathi API: ${message}`);
  }
}

export const api = {
  // System Health & Capabilities
  checkHealth: (): Promise<HealthResponse> => fetchJson<HealthResponse>('/api/v1/health'),

  getLanguageSupport: (): Promise<Record<string, LanguageSupportInfo>> =>
    fetchJson<Record<string, LanguageSupportInfo>>('/api/v1/languages/support'),

  syncAuthSession: (preferredLanguage: string, displayName?: string): Promise<{ authenticated: boolean; user: { uid: string; email: string; displayName: string | null; preferredLanguage: string } }> =>
    fetchJson('/api/v1/auth/session', {
      method: 'POST',
      attachAuth: true,
      body: JSON.stringify({ preferredLanguage, displayName }),
    }),

  // Commodities
  getCommodities: (category?: string): Promise<Commodity[]> => {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    return fetchJson<Commodity[]>(`/api/v1/commodities${query}`);
  },

  getCommodityByCode: (code: string): Promise<Commodity> =>
    fetchJson<Commodity>(`/api/v1/commodities/${encodeURIComponent(code)}`),

  // Mandis
  getMandis: (state?: string, search?: string): Promise<Mandi[]> => {
    const params = new URLSearchParams();
    if (state) params.set('state', state);
    if (search) params.set('search', search);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<Mandi[]>(`/api/v1/mandis${qs}`);
  },

  getMandiByCode: (code: string): Promise<Mandi> =>
    fetchJson<Mandi>(`/api/v1/mandis/${encodeURIComponent(code)}`),

  // Mandi Price Intelligence (Strict Provenance)
  getPrices: (
    commodityCode?: string,
    mandiCode?: string,
    filters?: {
      state?: string;
      district?: string;
      variety?: string;
      provenanceType?: string;
      priceDate?: string;
      search?: string;
      includeDemo?: boolean;
      page?: number;
      size?: number;
    },
  ): Promise<PriceRecord[]> => {
    const params = new URLSearchParams();
    if (commodityCode) params.append('commodityCode', commodityCode);
    if (mandiCode) params.append('mandiCode', mandiCode);
    if (filters?.state) params.set('state', filters.state);
    if (filters?.district) params.set('district', filters.district);
    if (filters?.variety) params.set('variety', filters.variety);
    if (filters?.provenanceType) params.set('provenanceType', filters.provenanceType);
    if (filters?.priceDate) params.set('priceDate', filters.priceDate);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.includeDemo) params.set('includeDemo', 'true');
    if (filters?.page !== undefined) params.set('page', String(filters.page));
    if (filters?.size !== undefined) params.set('size', String(filters.size));
    const qs = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<PriceRecord[]>(`/api/v1/prices${qs}`);
  },

  getVarieties: (commodityCode: string): Promise<string[]> =>
    fetchJson<string[]>(`/api/v1/prices/varieties?commodityCode=${encodeURIComponent(commodityCode)}`),

  comparePrices: (commodityCode: string, mandiCodes?: string[], variety?: string): Promise<PriceComparison> =>
    fetchJson<PriceComparison>('/api/v1/prices/compare', {
      method: 'POST',
      body: JSON.stringify({ commodityCode, mandiCodes: mandiCodes || [], variety }),
    }),

  calculateSellingReturn: (input: SellingCalculatorInput): Promise<SellingCalculatorResult> =>
    fetchJson<SellingCalculatorResult>('/api/v1/prices/calculate', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  syncMandiPrices: (adminKey?: string): Promise<IngestionSummary> =>
    fetchJson<IngestionSummary>('/api/v1/prices/sync', {
      method: 'POST',
      attachAuth: true,
      attachWatchlistKey: true,
      headers: adminKey ? { 'X-Admin-Key': adminKey } : {},
    }),

  getSyncStatus: (adminKey?: string): Promise<SyncStatus> =>
    fetchJson<SyncStatus>('/api/v1/prices/sync/status', {
      attachAuth: true,
      headers: adminKey ? { 'X-Admin-Key': adminKey } : {},
    }),

  // Weather Integration
  getWeather: (district = 'Ludhiana'): Promise<DistrictWeatherPayload> =>
    fetchJson<DistrictWeatherPayload>(`/api/v1/weather?district=${encodeURIComponent(district)}`),

  // Watchlist & Notification Delivery
  getWatchlist: (): Promise<WatchlistState> =>
    fetchJson<WatchlistState>('/api/v1/watchlist', {
      attachAuth: true,
      attachWatchlistKey: true,
    }),

  saveWatchlist: (payload: Partial<WatchlistState>): Promise<WatchlistState> =>
    fetchJson<WatchlistState>('/api/v1/watchlist', {
      method: 'PUT',
      attachAuth: true,
      attachWatchlistKey: true,
      body: JSON.stringify(payload),
    }),

  unsubscribeWatchlistAlerts: (): Promise<WatchlistState> =>
    fetchJson<WatchlistState>('/api/v1/watchlist/alerts', {
      method: 'DELETE',
      attachAuth: true,
      attachWatchlistKey: true,
    }),

  getNotifications: (): Promise<NotificationEvent[]> =>
    fetchJson<NotificationEvent[]>('/api/v1/notifications', {
      attachAuth: true,
      attachWatchlistKey: true,
    }),

  ackNotification: (id: number): Promise<{ acknowledged: boolean; id: number }> =>
    fetchJson<{ acknowledged: boolean; id: number }>(`/api/v1/notifications/${id}/ack`, {
      method: 'POST',
      attachAuth: true,
      attachWatchlistKey: true,
    }),

  // Government Schemes
  getSchemes: (category?: string, search?: string): Promise<GovernmentScheme[]> => {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (search) params.append('search', search);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return fetchJson<GovernmentScheme[]>(`/api/v1/schemes${qs}`);
  },

  getSchemeByCode: (code: string): Promise<GovernmentScheme> =>
    fetchJson<GovernmentScheme>(`/api/v1/schemes/${encodeURIComponent(code)}`),

  // Complaints
  registerComplaint: (request: ComplaintRequest): Promise<Complaint> =>
    fetchJson<Complaint>('/api/v1/complaints', {
      method: 'POST',
      body: JSON.stringify(request),
    }),

  getComplaints: (adminKey?: string): Promise<Complaint[]> =>
    fetchJson<Complaint[]>('/api/v1/complaints', {
      attachAuth: true,
      headers: adminKey ? { 'X-Admin-Key': adminKey } : {},
    }),

  getComplaintByRef: (referenceNumber: string, trackingToken?: string, adminKey?: string): Promise<Complaint> => {
    const headers: Record<string, string> = {};
    if (trackingToken) headers['X-Tracking-Token'] = trackingToken;
    if (adminKey) headers['X-Admin-Key'] = adminKey;
    return fetchJson<Complaint>(`/api/v1/complaints/${encodeURIComponent(referenceNumber)}`, {
      attachAuth: true,
      headers,
    });
  },

  deleteComplaint: (referenceNumber: string, trackingToken?: string): Promise<{ deleted: boolean; referenceNumber: string }> => {
    const headers: Record<string, string> = {};
    if (trackingToken) headers['X-Tracking-Token'] = trackingToken;
    return fetchJson<{ deleted: boolean; referenceNumber: string }>(
      `/api/v1/complaints/${encodeURIComponent(referenceNumber)}`,
      {
        method: 'DELETE',
        attachAuth: true,
        headers,
      },
    );
  },

  // Voice Assistant
  sendVoiceQuery: (queryText: string, language?: string, signal?: AbortSignal): Promise<VoiceQueryResponse> =>
    fetchJson<VoiceQueryResponse>('/api/v1/voice/query', {
      method: 'POST',
      signal,
      body: JSON.stringify({ queryText, language: language || 'hi' }),
    }),

  sendVoiceAudio: async (audioBlob: Blob, language?: string, signal?: AbortSignal): Promise<VoiceQueryResponse> => {
    const url = `${API_BASE_URL}/api/v1/voice/audio`;
    const formData = new FormData();
    formData.append('audio', audioBlob, 'recording.wav');
    if (language) {
      formData.append('language', language);
    }

    const executeUpload = async (isRetry = false): Promise<VoiceQueryResponse> => {
      try {
        const response = await fetch(url, {
          method: 'POST',
          body: formData,
          signal,
          headers: {
            Accept: 'application/json',
          },
        });

        if (response.status === 429 && !isRetry) {
          const retryHeader = response.headers.get('Retry-After');
          const retrySec = retryHeader ? parseInt(retryHeader, 10) : 2;
          const delayMs = Math.min(10000, Math.max(1000, (isNaN(retrySec) ? 2 : retrySec) * 1000));
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          return await executeUpload(true);
        }

        if (!response.ok) {
          let errorData: ApiError | undefined;
          let voiceData: VoiceQueryResponse | undefined;
          try {
            const json = await response.json();
            if (json.transcript !== undefined || json.responseText !== undefined) {
              voiceData = json as VoiceQueryResponse;
            } else {
              errorData = json as ApiError;
            }
          } catch {
            // Non-JSON response
          }
          const message = voiceData?.engineNotice || errorData?.message || `HTTP ${response.status}: ${response.statusText}`;
          throw new ApiClientError(response.status, message, errorData, voiceData);
        }

        return (await response.json()) as VoiceQueryResponse;
      } catch (err) {
        if (err instanceof ApiClientError) {
          throw err;
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw new ApiClientError(0, 'Voice request cancelled.');
        }
        const message = err instanceof Error ? err.message : 'Audio upload failed';
        throw new ApiClientError(0, `Cannot process audio query: ${message}`);
      }
    };

    return executeUpload(false);
  },
};

export { ApiClientError };
