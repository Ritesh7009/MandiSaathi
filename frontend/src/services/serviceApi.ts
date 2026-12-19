import { resolveApiBaseUrl, ApiClientError } from './apiClient';
import { getOptionalAuthHeaders } from '../lib/firebase';
import type {
  CaseFileDto,
  CitizenReferralDto,
  ServiceJourneySummary,
  ServiceSessionSnapshot,
  SourceCitationDto,
  VoiceDraftDto,
} from '../types/service';

const API_BASE = resolveApiBaseUrl();

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function serviceFetch<T>(
  path: string,
  options: RequestInit & { isMutation?: boolean; idempotencyKey?: string } = {},
): Promise<T> {
  const { isMutation = false, idempotencyKey, ...rest } = options;
  const authHeaders = await getOptionalAuthHeaders();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...authHeaders,
    ...(isMutation ? { 'X-Requested-With': 'MandiSaathi' } : {}),
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    ...(rest.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(rest.headers as Record<string, string> | undefined),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    credentials: 'include',
    headers,
  });

  if (!res.ok) {
    let errBody: Record<string, unknown> | undefined;
    try {
      errBody = await res.json();
    } catch {
      // non-json
    }
    throw new ApiClientError(
      res.status,
      String(errBody?.message || `HTTP ${res.status}`),
      errBody as never,
    );
  }

  return (await res.json()) as T;
}

export const serviceApi = {
  listJourneys: (): Promise<{ journeys: ServiceJourneySummary[]; allowDevDemoJourney: boolean }> =>
    serviceFetch('/api/v1/service/journeys'),

  createSession: (journeyCode?: string, language = 'hi'): Promise<{ snapshot: ServiceSessionSnapshot }> =>
    serviceFetch('/api/v1/service/sessions', {
      method: 'POST',
      isMutation: true,
      body: JSON.stringify({ journeyCode, language }),
    }),

  listUserSessions: (): Promise<{ sessions: ServiceSessionSnapshot[] }> =>
    serviceFetch('/api/v1/service/sessions'),

  getSession: (sessionPublicId: string): Promise<{ snapshot: ServiceSessionSnapshot }> =>
    serviceFetch(`/api/v1/service/sessions/${encodeURIComponent(sessionPublicId)}`),

  uploadVoiceDraft: (
    sessionPublicId: string,
    audioBlob: Blob,
    language: string,
    signal?: AbortSignal,
  ): Promise<VoiceDraftDto> => {
    const form = new FormData();
    form.append('audio', audioBlob, 'service-turn.wav');
    form.append('language', language);
    return serviceFetch(`/api/v1/service/sessions/${encodeURIComponent(sessionPublicId)}/turns/voice`, {
      method: 'POST',
      isMutation: true,
      body: form,
      signal,
    });
  },

  sendConfirmedMessage: (
    sessionPublicId: string,
    payload: {
      text: string;
      language: string;
      expectedVersion: number;
      confirmedByUser: boolean;
      draftId?: string | null;
      generateTts?: boolean;
    },
    idempotencyKey?: string,
  ): Promise<{
    snapshot: ServiceSessionSnapshot;
    assistantReply: string;
    audioBase64: string | null;
    citations: SourceCitationDto[];
    redactionWarning: string | null;
    uncertaintyFlag: boolean;
    replayedFromIdempotency: boolean;
  }> =>
    serviceFetch(`/api/v1/service/sessions/${encodeURIComponent(sessionPublicId)}/turns/message`, {
      method: 'POST',
      isMutation: true,
      idempotencyKey: idempotencyKey || newIdempotencyKey(),
      body: JSON.stringify(payload),
    }),

  patchFacts: (
    sessionPublicId: string,
    updates: Record<string, unknown>,
    expectedVersion: number,
    idempotencyKey?: string,
  ): Promise<{ snapshot: ServiceSessionSnapshot; replayedFromIdempotency: boolean }> =>
    serviceFetch(`/api/v1/service/sessions/${encodeURIComponent(sessionPublicId)}/facts`, {
      method: 'PATCH',
      isMutation: true,
      idempotencyKey: idempotencyKey || newIdempotencyKey(),
      body: JSON.stringify({ updates, expectedVersion }),
    }),

  confirmCaseFile: (
    sessionPublicId: string,
    expectedVersion: number,
    idempotencyKey?: string,
  ): Promise<{ caseFile: CaseFileDto; snapshot: ServiceSessionSnapshot; replayedFromIdempotency: boolean }> =>
    serviceFetch(`/api/v1/service/sessions/${encodeURIComponent(sessionPublicId)}/confirm`, {
      method: 'POST',
      isMutation: true,
      idempotencyKey: idempotencyKey || newIdempotencyKey(),
      body: JSON.stringify({ expectedVersion }),
    }),

  escalateSession: (
    sessionPublicId: string,
    reason: string,
    citizenNote: string,
    expectedVersion: number,
    idempotencyKey?: string,
  ): Promise<{ referral: CitizenReferralDto; snapshot: ServiceSessionSnapshot }> =>
    serviceFetch(`/api/v1/service/sessions/${encodeURIComponent(sessionPublicId)}/escalate`, {
      method: 'POST',
      isMutation: true,
      idempotencyKey: idempotencyKey || newIdempotencyKey(),
      body: JSON.stringify({ reason, citizenNote, expectedVersion }),
    }),

  getCaseFile: (caseRef: string): Promise<{ caseFile: CaseFileDto }> =>
    serviceFetch(`/api/v1/service/cases/${encodeURIComponent(caseRef)}`),

  getPrintableCaseUrl: (caseRef: string): string =>
    `${API_BASE}/api/v1/service/cases/${encodeURIComponent(caseRef)}?format=printable`,

  revokeSession: (sessionPublicId: string): Promise<{ revoked: boolean }> =>
    serviceFetch(`/api/v1/service/sessions/${encodeURIComponent(sessionPublicId)}/revoke`, {
      method: 'POST',
      isMutation: true,
      body: JSON.stringify({}),
    }),

  deleteSession: (sessionPublicId: string): Promise<{ deleted: boolean }> =>
    serviceFetch(`/api/v1/service/sessions/${encodeURIComponent(sessionPublicId)}`, {
      method: 'DELETE',
      isMutation: true,
    }),
};
