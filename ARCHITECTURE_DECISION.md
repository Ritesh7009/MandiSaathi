# Backend Architecture Decision Record (ADR-001)

**Status:** Accepted & Implemented  
**Canonical Backend:** Node.js + Express (`server.ts`, `server/`) + Drizzle ORM + PostgreSQL (`src/db/`)  
**Archived Reference:** `/backend` (Java / Spring Boot)  

## 1. Context

The MandiSaathi repository contained two parallel server implementations:
1. `/backend`: A Java Spring Boot application configured for port `8080`.
2. `/server.ts` & `/server/`: A TypeScript Express server serving the React 19 Vite frontend and `/api/v1/*` APIs on port `3000`.

Maintaining two separate backends created schema drift, duplicated business rules, inconsistent validation, and deployment failures when runtime proxies targeted `:8080` instead of `:3000`.

## 2. Decision

Select **Node.js + Express (TypeScript via `tsx`) backed by Cloud SQL PostgreSQL and Drizzle ORM** as the **sole canonical production backend**. Retain `/backend` strictly unmounted as historical reference without introducing any third backend runtime.

### Justification
- **Runtime Alignment**: Port `3000` single-process hosting serves both the React 19 PWA and `/api/v1/*` routes cleanly inside Cloud Run, Docker, and Render without reverse-proxy hops.
- **Type Safety Across Stack**: Shared TypeScript contracts (`server/types.ts`, `src/db/schema.ts`, `frontend/src/types/index.ts`) enforce uniform provenance, grievance, comparison, and weather schemas.
- **Cloud SQL PostgreSQL Integration**: Drizzle ORM provides indexed relational storage, atomic transactions (`complaintService`), and Unix socket pooling (`src/db/index.ts`).

## 3. Canonical Backend Directory Structure

- **Entrypoint**: `/server.ts` (dev Vite middleware + production static SPA + scheduled ingestion cron).
- **Application Factory**: `/server/app.ts` (Express routes, validation, security middleware).
- **Configuration**: `/server/config/env.ts` (typed env accessors cleanly isolated in Vitest).
- **Integrations**:
  - `/server/integrations/agmarknetClient.ts` (Agmarknet pagination, backoff retries, date/unit/price normalization)
  - `/server/integrations/gnaniClient.ts` (Gnani Prisma STT / Timbre TTS + `LANGUAGE_SUPPORT_MATRIX`)
  - `/server/integrations/weatherClient.ts` (Open-Meteo server proxy with explicit stale/unavailable handling)
- **Middleware**: `/server/middleware/security.ts`, `/src/middleware/auth.ts` (CSP, CORS, rate limiters, Firebase ID token verification, timing-safe admin key).
- **Services**: `comparisonService.ts`, `complaintService.ts`, `voiceService.ts`, `watchlistService.ts`.
- **Repositories & DB Schema**: `server/repositories/marketRepository.ts`, `src/db/schema.ts`, `src/db/index.ts`, `src/db/drizzle.config.ts`.

## 4. Database Schema (11 PostgreSQL Tables)

Persisted in PostgreSQL via Drizzle ORM (`src/db/schema.ts`):
`users`, `commodities`, `mandis`, `crop_varieties`, `price_records`, `ingestion_runs`, `government_schemes`, `complaints`, `complaint_status_history`, `watchlists`, and `notification_events`.
