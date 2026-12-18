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

# Application-level daily guardrails & response caching
GEMINI_DAILY_MAX_REQUESTS=400
GEMINI_DAILY_MAX_TOKENS=250000
GEMINI_RESPONSE_CACHE_TTL_MS=3600000

# Citizen Service Navigator feature flags
SERVICE_NAVIGATOR_ENABLED=true
SERVICE_ALLOW_DEV_DEMO_JOURNEY=false # Set true only for engineering demos
```

> **Billing Boundary Note**: Application-level counters (`GEMINI_DAILY_MAX_REQUESTS` and `GEMINI_DAILY_MAX_TOKENS`) bound unexpected traffic spikes and infinite loops in the Node.js runtime, while actual Google Cloud project quotas, rate tiers, and billing caps are enforced externally in Google Cloud Console.

---

## 2. Free-Tier-First Request Minimization Architecture

MandiSaathi uses `@google/genai` via `ai.interactions.create` (`server/integrations/geminiClient.ts`) with strict cost and quota discipline:

1. **Deterministic Multilingual NLU Fast-Path (`server/services/deterministicNlu.ts`)**:
   - Handles Hindi (`हिन्दी`), Punjabi (`ਪੰਜਾਬੀ`), Hinglish, and English extraction for state, agricultural district, crop, ownership/tenant cultivation type, clause-scoped document readiness statuses, questions, human escalation phrases, and clearly out-of-scope requests.
   - When deterministic extraction resolves the turn unambiguously, **zero Gemini calls are made**.
2. **Non-Personal Knowledge Response Cache (`server/services/knowledgeRetrievalService.ts`)**:
   - Caches verified grounded explanations keyed by `(journeyCode, packId, language, normalizedQuestion, chunkIds)` only when the redacted question contains no user-specific PII triggers.
3. **One-Time Document Embeddings & PostgreSQL Full-Text Fallback**:
   - Knowledge chunk embeddings are generated once at document ingestion (`knowledgeIngestionService.ts`) rather than per query.
   - Runtime retrieval gracefully uses PostgreSQL `tsvector` + lexical ranking whenever vector embeddings or external API keys are unavailable.
4. **Graceful Degradation (Missing Key / `429` Quota / Timeout)**:
   - Missing `GEMINI_API_KEY`, `429 RESOURCE_EXHAUSTED`, or request timeouts **never crash active citizen sessions** and **never silently invent facts** or prematurely advance workflow stages (`CASE_FILE_GENERATED`).
   - Instead, deterministic checklist slots remain interactive and approved source passages are rendered directly via `buildDeterministicGroundedSummary()`.
