export interface LocalServiceDraft {
  sessionPublicId: string;
  baseSessionVersion: number;
  noteText: string;
  updatedAt: string;
}

const DRAFT_KEY_PREFIX = 'mandisaathi_svc_local_draft:';
const ACTIVE_SESSION_ID_KEY = 'mandisaathi_svc_active_id';

export function getStoredActiveSessionId(): string {
  try {
    return localStorage.getItem(ACTIVE_SESSION_ID_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredActiveSessionId(sessionPublicId: string | null): void {
  try {
    if (!sessionPublicId) {
      localStorage.removeItem(ACTIVE_SESSION_ID_KEY);
    } else {
      localStorage.setItem(ACTIVE_SESSION_ID_KEY, sessionPublicId);
    }
  } catch {
    // ignore storage limits
  }
}

export function loadLocalServiceDraft(sessionPublicId: string): LocalServiceDraft | null {
  if (!sessionPublicId) return null;
  try {
    const raw = localStorage.getItem(`${DRAFT_KEY_PREFIX}${sessionPublicId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalServiceDraft;
    if (typeof parsed.noteText !== 'string' || typeof parsed.baseSessionVersion !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalServiceDraft(draft: LocalServiceDraft): void {
  try {
    localStorage.setItem(`${DRAFT_KEY_PREFIX}${draft.sessionPublicId}`, JSON.stringify(draft));
  } catch {
    // ignore quota errors
  }
}

export function clearLocalServiceDraft(sessionPublicId: string): void {
  if (!sessionPublicId) return;
  try {
    localStorage.removeItem(`${DRAFT_KEY_PREFIX}${sessionPublicId}`);
  } catch {
    // ignore storage errors
  }
}

export function listAllLocalDrafts(): LocalServiceDraft[] {
  const results: LocalServiceDraft[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(DRAFT_KEY_PREFIX)) {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw) as LocalServiceDraft;
          if (parsed && parsed.sessionPublicId) results.push(parsed);
        }
      }
    }
  } catch {
    // ignore
  }
  return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
