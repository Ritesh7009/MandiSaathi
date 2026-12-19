# MandiSaathi — API & Free-Tier Gemini Configuration Guide

## 1. Environment Variables

Configure Gemini and Citizen Service Navigator behavior in server environment variables (never in client `VITE_*` variables or committed `.env` files):

```bash
# Required for live Gemini NLU and grounded explanation generation
GEMINI_API_KEY=<server-only-gemini-api-key>

# Configurable model aliases (never hardcoded in application logic)
GEMINI_NLU_MODEL=gemini-3.1-flash-lite
GEMINI_EXPLANATION_MODEL=gemini-4-hydrogen
GEMINI_EMBEDDING_MODEL=gemini-embedding-2
GEMINI_TIMEOUT_MS=30000

# Persistent PostgreSQL daily guardrails & response caching (UTC rollover)
GEMINI_DAILY_MAX_REQUESTS=30
GEMINI_DAILY_MAX_TOKENS=100000
GEMINI_RESPONSE_CACHE_TTL_MS=300000

# Citizen Service Navigator feature flags
SERVICE_NAVIGATOR_ENABLED=true
SERVICE_ALLOW_DEV_DEMO_JOURNEY=false # Set true only for engineering demos
```

> **Billing Boundary Note**: Application-level budgets are persisted atomically in Cloud SQL PostgreSQL (`service_ai_usage_ledger`) using `pg_advisory_xact_lock`, UTC day rollover, and SHA-256 `accountScope` isolation (`GEMINI_DAILY_MAX_REQUESTS=30`, `GEMINI_DAILY_MAX_TOKENS=100000`). Google Cloud project quotas, rate tiers, and external billing caps remain managed in Google Cloud Console.

---

## 2. Live Runtime Status (Verified 19 Dec 2026)

| Service / Capability | Verified Runtime Status | Notes |
| --- | --- | --- |
| Cloud SQL PostgreSQL | `UP` (23 public tables) | `service_ai_usage_ledger` deployed via `drizzle/0001_abnormal_hydra.sql` (`persistenceMode: "POSTGRESQL"`). |
| Gnani AI Voice (STT / TTS) | `CONFIGURED` (`GNANI_LIVE`) | Live `/api/v1/voice/query` synthesized Timbre TTS audio in `199ms` on local runtime. |
| Agmarknet / data.gov.in | `CONFIGURED` | 278 official mandi records synced; strict location filtering confirmed (no Jodhpur substitution). |
| Gemini API | `UNCONFIGURED` (`geminiNluConfigured: false`) | `GEMINI_API_KEY` is absent in this workspace runtime; deterministic multilingual NLU fallback active. |

---

## 3. Free-Tier-First Request Minimization Architecture

1. **Deterministic Multilingual NLU Fast-Path (`server/services/deterministicNlu.ts`)**:
   - Handles English, Hindi (`हिन्दी`), Hinglish, and Punjabi (`ਪੰਜਾਬੀ`) extraction for state, district, crop, ownership/tenant status, negation, ambiguous family land detection (does not auto-confirm `OWNER`), document readiness, escalation, and generic enum matching for alternate organizer journeys.
   - Zero Gemini calls occur when deterministic extraction resolves the turn unambiguously.
2. **Persistent Atomic Usage Ledger (`server/services/aiUsageLedgerService.ts`)**:
   - Reserves request/estimated-token budget *before* calling Gemini and reconciles actual `inputTokens`/`outputTokens` afterwards. Unmeasured provider responses preserve conservative reservations and increment `missingUsageCount` without fabricating token counts.
   - Admin endpoint `GET /api/v1/service/admin/ai-usage` reports daily breakdown by model.
3. **Non-Personal Knowledge Response Cache & PostgreSQL FTS Fallback**:
   - Caches verified non-personal grounded answers safely for `GEMINI_RESPONSE_CACHE_TTL_MS` (`300000ms`) and falls back to PostgreSQL full-text search whenever embeddings or Gemini credentials are unavailable.
4. **Graceful Degradation (Missing Key / `429` Quota / Timeout)**:
   - Never crashes active sessions, never fabricates facts, and never auto-switches to paid models.
