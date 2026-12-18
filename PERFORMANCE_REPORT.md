# Frontend Bundle & Runtime Performance Report

**Project:** MandiSaathi  
**Measurement Date:** 2026-12-17  

---

## 1. Production Build Asset Inventory (`vite build` / Vite v8.4.1)

Measured directly from `npm run build` output (`tsc --noEmit -p frontend/tsconfig.json && vite build frontend --config frontend/vite.config.ts`, build duration `3.82s`):

| Asset / Chunk | Raw Size | Gzip Size | Role |
|---|---:|---:|---|
| `frontend/dist/index.html` | `5.12 kB` | — | SPA HTML shell + PWA manifest links |
| Main CSS bundle | `380.03 kB` | `59.51 kB` | Tailwind CSS + design system tokens |
| Main app bundle (`index-*.js`) | `1,462.78 kB` | `405.52 kB` | Core application shell & primary routes |
| `react` vendor chunk | `747.59 kB` | `209.34 kB` | React runtime & routing libraries |
| `three` vendor chunk | `524.72 kB` | `129.61 kB` | 3D WebGL backdrop (`ThreeTerrainBackdrop`) |
| `charts` vendor chunk | `416.81 kB` | `112.83 kB` | Price chart visualization library |
| `motion` vendor chunk | `370.94 kB` | `132.70 kB` | Framer Motion animations |
| `lottie_light` vendor chunk | `168.91 kB` | `47.30 kB` | Vector motion animations |
| Route/feature lazy chunks | Split | Split | `NotFound`, `ThreeTerrainBackdrop` |

---

## 2. Backend Latency & Upstream Caching Optimizations

Verified in `server/integrations/` and `server/repositories/marketRepository.ts`:

- **Agricultural Weather Proxy Cache (`server/integrations/weatherClient.ts`)**: Caches Open-Meteo responses per canonical district for **30 minutes** server-side (`30 * 60 * 1000 ms`), avoiding redundant upstream fetches across concurrent farmer page loads while marking cached/live state transparently.
- **PostgreSQL Connection Pooling (`src/db/index.ts`)**: Uses `pg.Pool` (`max: 10`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 10000`) with automatic Cloud SQL Unix socket support (`INSTANCE_CONNECTION_NAME` / `/cloudsql/...`) or TCP host configuration.
- **Agmarknet Backoff & Rate-Limit Resilience (`server/integrations/agmarknetClient.ts`)**: Handles `HTTP 429` / transient `5xx` responses with retry/backoff, request rate limiting on `/api/v1/prices/sync` (`6 req/min`), and persisted sync telemetry so page views always read local PostgreSQL indexed rows rather than blocking on upstream `data.gov.in` HTTP calls.
- **Audio Upload Guard (`server/app.ts`)**: Rate-limiting runs **before** `multer` memory buffering, capping audio uploads to `8 MB` / `1 file`.

---

## 3. Observed Local Runtime Timings & Honest Measurement Boundaries

- **Local Cold Route Navigation (Playwright against dev middleware server on `http://127.0.0.1:3000`)**:
  - Initial cold document + dev module transform on first route: `~8.0s` (unbundled TSX/Vite dev middleware overhead).
  - Subsequent SPA route transitions during the Playwright sweep: `~2.6s` per route across all 10 routes × 3 viewports with zero HTTP `5xx` errors or stalled assets.
- **Lighthouse Measurement Disclosure**: Standalone Lighthouse CLI audits (`LCP`, `CLS`, `INP`, `TBT` lab scores) were **not** executed in this container environment; numeric Lighthouse scores are intentionally omitted rather than estimated.

---

## 4. Recommended Post-Release Performance Improvements

1. **Lazy-Load Secondary Routes & Charts**: Convert heavy pages (`/crops`, `/compare`, `/prices`, and chart components) to `React.lazy` in `frontend/src/App.tsx` to trim the `1,462.78 kB` (`405.52 kB` gzip) initial `index-*.js` payload below Vite's `500 kB` chunk threshold.
2. **Pre-Warm Cloud SQL & Agmarknet Sync via Cloud Scheduler**: Rely on the scheduled background ingestion (`MANDI_DATA_CRON`, default `0 0 */6 * * *`) rather than on-demand client triggers so interactive price queries stay consistently sub-50ms from indexed PostgreSQL tables.
3. **Run Lighthouse Against Built Production Preview (`npm run start`)**: Benchmark `frontend/dist` under production compression before high-traffic promotional campaigns.
