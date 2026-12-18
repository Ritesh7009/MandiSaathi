# Initial Repository & Baseline Audit

**Project:** MandiSaathi  
**Audit Date:** 2026-12-16 – 2026-12-17  
**Repository:** `https://github.com/Ritesh7009/MandiSaathi`  

## 1. Pre-Remediation Inventory & Findings

An end-to-end audit of the workspace identified the following structural, data-integrity, security, and build issues prior to remediation:

### Dual-Backend Architecture Conflict
- **Spring Boot (`/backend`)**: Contained Java Maven controllers, repositories, and services targeting port `8080`.
- **Node.js / Express (`server.ts`, `server/`)**: Contained active Vite middleware hosting on port `3000` (required by AI Studio runtime) alongside lightweight endpoints.
- **Conflicting Configs**: Frontend `vite.config.ts` and legacy environment files referenced `:8080`, causing routing divergence between development and containerized deployments.

### Data Provenance & Integrity Gaps
- Seed/reference price rows lacked strict separation from live Agmarknet (`data.gov.in`) records.
- Historical comparisons could mix mismatched reporting dates, varieties, or units, and demo pricing risked appearing alongside official filings.
- Hardcoded fallback values existed for crop comparison quantities (fixed `50 Qtl` assumptions) and weather tiles when upstream feeds failed.

### Persistence & Auth Fragility
- Critical operational records (complaints, watchlists, notifications, ingestion audit runs) relied on ephemeral state instead of Cloud SQL PostgreSQL.
- `firebase` client dependency was present in root `package.json` but absent from `frontend/package.json`, causing isolated frontend `tsc --noEmit` deployment build failures (`TS2307: Cannot find module 'firebase/app'`).
- Static unguarded JSON imports of `firebase-applet-config.json` caused build/boot failures whenever Firebase OAuth config was absent in CI or cold environments.

### Voice & Comparison UX Gaps
- Audio speech pipelines needed strict rejection of missing/empty audio payloads (`400`/`503`) with zero simulated transcripts.
- Missing explicit 10-language coverage disclosure separating full UI + voice (`hi`, `pa`, `en`) from core localized + STT (`mr`, `gu`, `bn`, `te`, `ta`, `kn`, `ml`).
- Tablet (`768px`) header navigation overflowed horizontally by `35px`.

## 2. Baseline Remediation Actions Taken

1. Consolidated runtime ownership onto **Node.js 22 + Express (`server.ts`, `server/`) + Drizzle ORM + Cloud SQL PostgreSQL (`src/db/`)**, keeping `/backend` unmounted for archival reference.
2. Implemented strict 3-tier provenance (`OFFICIAL_INGESTION`, `HISTORICAL_VERIFIED`, excluded `DEMO_REFERENCE`).
3. Fixed isolated workspace TypeScript builds (`frontend/package.json`, `Settings.tsx`, `frontend/src/lib/firebase.ts`, `src/lib/firebase-admin.ts`, root `tsconfig.json`).
4. Eliminated tablet header overflow (`Header.tsx`) and unlocked unconditional farmer selling-return planning (`MandiComparison.tsx`).
