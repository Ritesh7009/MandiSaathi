# Automated & Live Verification Results

**Project:** MandiSaathi  
**Verification Date:** 2026-12-17  

---

## 1. TypeScript & Production Build Checks

| Check | Command | Outcome | Details |
|---|---|---|---|
| Backend & Test TypeScript Check | `npx tsc --noEmit -p tsconfig.json` | **PASS (0 errors)** | Typechecks `server.ts`, `server/**/*.ts`, `src/**/*.ts`, and `tests/**/*.ts`. |
| Frontend TypeScript + Vite Production Build | `npm run build` (`tsc --noEmit -p frontend/tsconfig.json && vite build frontend --config frontend/vite.config.ts`) | **PASS (0 errors)** | Resolved prior `TS2307` (`firebase/app`, `firebase/auth`) and `TS7006` (`Settings.tsx`) failures; built cleanly in `3.82s`. |
| Docker Multi-Stage Build Compatibility | Verified `Dockerfile` line 23 (`firebase-applet-config.jso[n]`) | **PASS** | Tolerates absent `firebase-applet-config.json` in container snapshots. |

---

## 2. Automated Test Suite (`npm test` / Vitest v5.1.2)

Unit and API integration tests run offline via Vitest (`VITEST=true`, `SQL_HOST=''` isolation in `server/config/env.ts`) alongside React Testing Library + `jsdom`:

- **Total Suites:** `4 / 4 passed`
- **Total Tests:** `17 / 17 passed`

| Test File | Tests | Scope Verified |
|---|---|---|
| `tests/dataIntegrity.test.ts` | 4 | Provenance isolation (`OFFICIAL_INGESTION` vs excluded `DEMO_REFERENCE`), `min <= modal <= max` validation, invalid/inverted price range rejection, zero demo leakage in voice/comparison queries. |
| `tests/agmarknetAndComparison.test.ts` | 6 | Agmarknet response parsing/normalization, duplicate protection, unit/variety compatibility checks in `compareMarkets`, configurable calculator math without fixed `50 Qtl` assumptions, language honesty (`LANGUAGE_SUPPORT_MATRIX`). |
| `tests/securityAndComplaints.test.ts` | 4 | Security headers (`nosniff`, `SAMEORIGIN`, CSP, removed `x-powered-by`), disallowed CORS `OPTIONS` `403` / omitted `Access-Control-Allow-Origin`, SHA-256 grievance tracking token creation/lookup/admin patch/409 duplicate/self-erasure + PII masking, unconfigured/empty audio rejection (`503`/`400`) without simulated transcripts. |
| `tests/frontendComponents.test.tsx` | 3 | Headless `jsdom` rendering for legal disclosures, calculator disclaimer (estimated returns vs guaranteed profits), and core comparison UI state. |

---

## 3. Live End-to-End Backend & Database Telemetry (`http://127.0.0.1:3000`)

Executed against the live Express server bound to port `3000` with **Cloud SQL PostgreSQL** (`turnkey-pipe-6n96h:asia-southeast1:ai-studio-ec9b95e5`) and upstream integrations:

- **Database Persistence & Sync Status (`GET /api/v1/prices/sync/status`)**:
  - `officialRecordCount`: **`60`** verified `OFFICIAL_INGESTION` market price records persisted in Cloud SQL.
  - `lastSuccessfulSyncAt`: **`2026-12-17T20:01:22.592Z`**.
  - `recentRuns` audit trail: Shows both successful Agmarknet ingestion runs (Runs `3` and `4`, `30` records each from `api.data.gov.in`) and authentic upstream `HTTP 429` rate-limit failures (Runs `1` and `2`, status `FAILED`), confirming transparent audit logging rather than fabricated green telemetry.
- **Live Agricultural Weather (`GET /api/v1/weather?district=Ludhiana`)**:
  - Returned real Open-Meteo / ECMWF telemetry (`10.1°C`, `95%` humidity, `0 mm` rain, `2.8 km/h` wind, `Clear Sky`) with `isFallback: false` and explicit forecast attribution.

---

## 4. Headless Browser Matrix (Playwright Chromium)

Executed using `/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell` across all **10 routes** (`/`, `/prices`, `/compare`, `/crops`, `/more`, `/complaints`, `/settings`, `/privacy`, `/terms`, `/disclosures`) × **3 viewports** (`360×800` mobile, `768×1024` tablet, `1440×900` desktop):

- **Total Route × Viewport Checks:** **`30 / 30 passed`**
- **Horizontal Overflow (`scrollWidth > innerWidth`)**: **`0px` overflow on all 30/30 checks** (after resolving the prior `35px` tablet overflow in `Header.tsx`).
- **Console Errors:** **`0`** across all 30 checks.
- **Uncaught `pageerror` Events:** **`0`** across all 30 checks.
- **HTTP `5xx` Network Responses:** **`0`** across all 30 checks.
- **Accessibility & WebMCP Checks:** `hasH1: true`, `mainPresent: true`, and `hasWebCmd: true` confirmed on all 30 checks.
- **Interactive Functional Probe (`/compare`)**: Entered `20 Qtl` at `₹2,500/Qtl` in `[data-testid="selling-return-calculator"]`; UI dynamically computed Gross Selling Amount `₹50,000` with explicit expense breakdown and non-guarantee disclaimer.
