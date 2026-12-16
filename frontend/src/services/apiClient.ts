import {
  Commodity,
  HealthResponse,
  Mandi,
  PriceRecord,
  PriceComparison,
  GovernmentScheme,
  Complaint,
  ComplaintRequest,
  VoiceQueryResponse,
  IngestionSummary,
  SyncStatus,
  ApiError,
} from '../types';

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

async function fetchJson<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...options.headers,
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      let errorData: ApiError | undefined;
      try {
        errorData = await response.json();
      } catch {
        // Non-JSON response
      }
      const message = errorData?.message || `HTTP ${response.status}: ${response.statusText}`;
      throw new ApiClientError(response.status, message, errorData);
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    const message = err instanceof Error ? err.message : 'Network request failed';
    throw new ApiClientError(0, `Cannot connect to MandiSaathi API: ${message}`);
  }
}

export const api = {
  // System Health
  checkHealth: (): Promise<HealthResponse> => fetchJson<HealthResponse>('/api/v1/health'),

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

  // Mandi Price Intelligence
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

  syncMandiPrices: (adminKey?: string): Promise<IngestionSummary> =>
    fetchJson<IngestionSummary>('/api/v1/prices/sync', {
      method: 'POST',
      headers: adminKey ? { 'X-Admin-Key': adminKey } : {},
    }),

  getSyncStatus: (adminKey?: string): Promise<SyncStatus> =>
    fetchJson<SyncStatus>('/api/v1/prices/sync/status', {
      headers: adminKey ? { 'X-Admin-Key': adminKey } : {},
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
      headers: adminKey ? { 'X-Admin-Key': adminKey } : {},
    }),

  getComplaintByRef: (referenceNumber: string, trackingToken?: string, adminKey?: string): Promise<Complaint> => {
    const headers: Record<string, string> = {};
    if (trackingToken) headers['X-Tracking-Token'] = trackingToken;
    if (adminKey) headers['X-Admin-Key'] = adminKey;
    return fetchJson<Complaint>(`/api/v1/complaints/${encodeURIComponent(referenceNumber)}`, { headers });
  },

  // Voice Assistant
  sendVoiceQuery: (queryText: string, language?: string): Promise<VoiceQueryResponse> =>
    fetchJson<VoiceQueryResponse>('/api/v1/voice/query', {
      method: 'POST',
      body: JSON.stringify({ queryText, language: language || 'hi' }),
    }),

  sendVoiceAudio: async (audioBlob: Blob, language?: string): Promise<VoiceQueryResponse> => {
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
          headers: {
            Accept: 'application/json',
          },
        });

        // Handle HTTP 429 rate limit respecting Retry-After header
        if (response.status === 429 && !isRetry) {
          const retryHeader = response.headers.get('Retry-After');
          const retrySec = retryHeader ? parseInt(retryHeader, 10) : 2;
          const delayMs = Math.min(10000, Math.max(1000, (isNaN(retrySec) ? 2 : retrySec) * 1000));
          console.warn(`[Voice API] HTTP 429 rate limit encountered. Retrying in ${delayMs}ms...`);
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
        const message = err instanceof Error ? err.message : 'Audio upload failed';
        throw new ApiClientError(0, `Cannot process audio query: ${message}`);
      }
    };

    return executeUpload(false);
  },
};

export { ApiClientError };
