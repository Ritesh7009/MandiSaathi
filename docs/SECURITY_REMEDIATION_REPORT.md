# MandiSaathi — Security & Privacy Remediation Report

## 1. Dependency Reproducibility & CI Hardening (P0)

- **Root Cause**: Incomplete `package-lock.json` lacked optional `@napi-rs/canvas` platform variants, breaking `npm ci` in Linux GitHub Actions.
- **Fix**: Regenerated `/package-lock.json` via `npm install --package-lock-only --no-audit --no-fund` (Node 22.24.0, npm 10.9.9) and hardened `/Dockerfile` to run strict `COPY package.json package-lock.json ./` and `RUN npm ci` with no fallback installs. Clean-directory `npm ci --dry-run` exited `0` (`added 903 packages in 1s`).

---

## 2. Mandatory Concurrency & Idempotency Enforcement (P0)

- **Files Modified**: `server/routes/serviceRoutes.ts`, `server/services/serviceOrchestrator.ts`, `frontend/src/services/serviceApi.ts`, `tests/servicePhase5ApiAndSecurity.test.ts`, `tests/serviceFinalStabilization.test.ts`.
- **Server Gates Verified Live (19 Dec 2026)**:
  - `Idempotency-Key` header (6–128 chars) is **mandatory** on `turns/message`, `facts`, `confirm`, and `escalate` (`400 IDEMPOTENCY_KEY_REQUIRED`).
  - `expectedVersion` (integer >= 1) is **mandatory** on all 4 mutating routes (`400 VERSION_REQUIRED`).
  - Expired idempotency records replace cleanly via `onConflictDoUpdate` (`setWhere: lte(expiresAt, new Date())`).
  - Concurrent mutation races replay exact idempotent matches if the same key won; distinct keys receive `409 VERSION_CONFLICT` with a fresh snapshot; payload mismatch on an existing key returns `409 IDEMPOTENCY_CONFLICT`.
  - Confirmed live against `http://127.0.0.1:3000`: missing `Idempotency-Key` -> `400 IDEMPOTENCY_KEY_REQUIRED`, missing `expectedVersion` -> `400 VERSION_REQUIRED`, cleanup `DELETE` -> `200`.

---

## 3. Persistent Gemini Budget Ledger (P0)

- **Files Modified**: `src/db/schema.ts`, `drizzle/0001_abnormal_hydra.sql`, `server/services/aiUsageLedgerService.ts`, `server/integrations/geminiClient.ts`, `server/routes/serviceRoutes.ts`, `server/app.ts`.
- Added `service_ai_usage_ledger` (15 columns, 2 indexes) in Cloud SQL PostgreSQL with atomic `pg_advisory_xact_lock` reservation/reconciliation, UTC rollover, and SHA-256 `accountScope` isolation.
- Migration check passed (`2 SQL migration file(s) inspected, 0 unapproved destructive statements`).

---

## 4. Speech, Session Isolation & Grounding Controls

- **Server-Issued Voice Drafts (`DRF-*`)**: Transient in-RAM Gnani AI STT scrubs Aadhaar/PAN/IFSC/phone digits and binds `VOICE_STT` provenance strictly to single-use `draftId`.
- **Private Headers & Service Worker Bypass**: `Cache-Control: no-store, no-cache, must-revalidate, private` on all session, case, and admin routes; bypassed in `frontend/public/sw.js`.
- **Claim Verification (`claimVerificationService.ts`)**: Deterministic post-check strips prompt-injection directives and enforces verbatim anchor presence, numeric/date fidelity, negation polarity, modality, and conditional clauses.
