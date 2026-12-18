# MandiSaathi (मंडी साथी / ਮੰਡੀ ਸਾਥੀ)

Voice-first, multilingual agricultural market intelligence platform for Indian farmers.

> **Independent Platform Notice**: MandiSaathi is an independent agricultural decision-support tool and is **not** affiliated with the Government of India, Agmarknet, or CPGRAMS.

---

## 1. Canonical Production Architecture

MandiSaathi runs on a **unified TypeScript full-stack runtime**:
- **Backend Server (`server.ts`, `server/`)**: Node.js 22 + Express REST API serving `/api/v1/*`, scheduled market ingestion, live Open-Meteo weather integration, Gnani STT/TTS voice pipeline, Firebase Admin token verification, and production static assets.
- **Database (`src/db/schema.ts`, `drizzle/`)**: PostgreSQL 16 (Cloud SQL) managed via **versioned Drizzle SQL migrations** (`db:generate`, `db:migrate`, `db:migrate:check` — never `db:push` in production) across the 11 core MandiSaathi tables plus 11 additive Citizen Service Navigator tables (`service_journeys`, `service_knowledge_packs`, `service_knowledge_documents`, `service_knowledge_chunks`, `service_sessions`, `service_session_turns`, `service_case_files`, `service_escalations`, `service_idempotency_keys`, `service_audit_events`, `service_eval_runs`).
- **Frontend (`frontend/`)**: React 19 + TypeScript + Vite 8 + Tailwind CSS PWA with IndexedDB verified-data offline caching, Recharts visualization, explicit offline service draft conflict controls, and mobile-first accessible layouts.

*(Note: The legacy Spring Boot `/backend` directory is retained in the repository solely for historical reference and is **not** part of the active production runtime. See [`ARCHITECTURE_DECISION.md`](ARCHITECTURE_DECISION.md).)*

---

## 2. Core Features & Data Provenance Rules

### Strict Agricultural Data Provenance
MandiSaathi enforces explicit provenance classification on every price record:
- `OFFICIAL_INGESTION`: Live APMC closed-auction filings ingested from Agmarknet via `data.gov.in` (preserves original reporting dates, variety, unit, and source URL).
- `HISTORICAL_VERIFIED`: Authentic archived market records when confirmed upstream filings exist.
- `DEMO_REFERENCE`: Demonstration entries excluded by default from `/api/v1/prices`, comparisons, voice answers, and offline IndexedDB caches.

When live upstream filings are unavailable, MandiSaathi renders a clear unavailable-data state instead of inventing numbers.

### Key Capabilities
- **Voice Assistant (`/api/v1/voice/audio`, `/api/v1/voice/query`)**: Processes real recorded 16kHz WAV audio via Gnani AI STT/TTS without sample-question fallbacks or simulated transcripts. Supports cancellation, mic testing, text fallback, and explicit language coverage disclosure (`COMPLETE` for `hi`, `pa`, `en`; `CORE_LOCALIZED` + Cloud STT for `mr`, `gu`, `bn`, `te`, `ta`, `kn`, `ml`).
- **Citizen Service Navigator (`/service`, `/cases`, `/api/v1/service/*`)**: Feature-flagged (`SERVICE_NAVIGATOR_ENABLED`) multilingual public-service guidance platform featuring:
  - RAM-only Gnani audio processing with **mandatory citizen transcript review/edit confirmation** before storing or extracting any turn.
  - Immutable versioned Knowledge Packs (`DRAFT -> REVIEWED -> APPROVED_PUBLISHED -> RETIRED`) with strict scope isolation (`PINNED_SESSION` vs `PUBLIC_OPEN`) and passage-level claim citation verification.
  - Deterministic workflow state machine & conditional rule evaluator producing honest checklists (`CONFIRMED_CONVERSATIONAL` vs `CITIZEN_REPORTED` vs `MISSING` vs `SELF_REPORTED_READY_FOR_SUBMISSION`), printable Case File dossiers, and non-fabricated `CITIZEN_READY_REFERRAL_SUMMARY` outputs.
  - `HttpOnly` session cookies, CSRF origin/header guards, optimistic concurrency locks (`version`), `Idempotency-Key` replay safety, PII scrubbing prior to LLM calls, and self-service session revocation/erasure.
  - See [`docs/ORGANIZER_PACK_GUIDE.md`](docs/ORGANIZER_PACK_GUIDE.md) for zero-code EY Techathon organizer pack onboarding.
- **Mandi Comparison & Selling Return Calculator (`/compare`, `/api/v1/prices/compare`, `/api/v1/prices/calculate`)**: Compares only records with matching commodity, variety, auction date, measurement unit, and provenance, lists omitted mandis transparently, and calculates gross amount, freight (`₹/Qtl` or `₹/km`), loading/unloading charges, market fee %, and estimated net selling return (clearly marked non-guaranteed).
- **Live Agricultural Weather (`/api/v1/weather`)**: District-level temperature, humidity, wind, rainfall, observation timestamps, and 3-day Open-Meteo forecasts cached in PostgreSQL with explicit stale/unavailable states separated from ICAR/SAU crop-stage calendars.
- **User-Controlled Watchlist & Alerts (`/api/v1/watchlist`, `/api/v1/notifications`)**: Empty by default; farmers select preferred crops/mandis, configure % threshold alerts, manage browser notification permission, and unsubscribe anytime.
- **Durable Grievance Ledger (`/api/v1/complaints`)**: PostgreSQL-persisted internal issue tracking with SHA-256 hashed tracking tokens (`X-Tracking-Token`), phone masking, rate limiting, duplicate protection, status history timeline, 365-day retention policy, and self-service deletion.

---

## 3. Environment Setup

Copy `.env.example` to `.env` and set secrets securely (never commit `.env` or expose keys to `frontend/`):

```bash
cp .env.example .env
```

Required / configurable environment variables:
- PostgreSQL: `SQL_HOST`, `SQL_PORT`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_SSL`
- External APIs: `DATA_GOV_IN_API_KEY`, `GNANI_API_KEY`
- Gemini AI (env-driven, zero hardcoded defaults): `GEMINI_API_KEY`, `GEMINI_NLU_MODEL`, `GEMINI_EXPLANATION_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_TIMEOUT_MS`
- Citizen Service Feature Flags & Session Security: `SERVICE_NAVIGATOR_ENABLED`, `SERVICE_ALLOW_DEV_DEMO_JOURNEY`, `SERVICE_COOKIE_SECRET`, `SERVICE_SESSION_TTL_HOURS`, `SERVICE_SESSION_RETENTION_DAYS`, `SERVICE_AUDIT_RETENTION_DAYS`
- Security & Admin: `FIREBASE_PROJECT_ID`, `ADMIN_API_KEY`, `ADMIN_EMAILS`, `CORS_ALLOWED_ORIGINS`

---

## 4. Development, Testing & Build Commands

```bash
# Install dependencies
npm install

# Start integrated Express + Vite dev server on port 3000
npm run dev

# Generate & audit versioned Drizzle SQL migrations (never use db:push in production)
npm run db:generate
npm run db:migrate:check
npm run db:migrate

# Run server & frontend TypeScript validation + production Vite bundle
npm run lint
npx tsc --noEmit -p tsconfig.json
npm run build

# Run automated Vitest backend & frontend test suite
npm test

# Start production server on port 3000
npm start
```

---

## 5. Docker Deployment

```bash
docker compose up --build -d
curl http://127.0.0.1:3000/api/v1/health
```

See [`docs/DATABASE_BACKUP_AND_RECOVERY.md`](docs/DATABASE_BACKUP_AND_RECOVERY.md) for Cloud SQL backup, `pg_dump`, restore, migration rollback, and retention purge procedures.
