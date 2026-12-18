# Data Integrity & Provenance Audit Report

**Scope:** `server/seedData.ts`, `server/integrations/agmarknetClient.ts`, `server/repositories/marketRepository.ts`, `server/services/comparisonService.ts`, `server/services/voiceService.ts`, and frontend price/weather views.

## 1. Explicit Provenance Model

Every agricultural price record in MandiSaathi enforces one of three strict classifications:

| Classification | `verified` Flag | Default Visibility | Used in Voice / Comparisons / Alerts | Origin |
| :--- | :---: | :---: | :---: | :--- |
| `OFFICIAL_INGESTION` | `true` | Shown by default | **Yes** | Live Agmarknet (`data.gov.in`) ingestion |
| `HISTORICAL_VERIFIED` | `true` | Shown by default | **Yes** | Authentic verified historical datasets only |
| `DEMO_REFERENCE` | `false` | **Hidden** unless `?includeDemo=true` | **Never** | Seeded reference samples in `server/seedData.ts` |

## 2. Eliminated Synthetic Patterns

- **Zero Price Fabrication**: Verified `server/seedData.ts` contains zero `Math.random()` formulas, synthetic variety premiums, artificial daily variations, or fabricated arrival quantities (`arrivalQuantity: null` on all demo references).
- **No Fake Historical Timestamps**: Original reporting dates (`arrival_date` parsed via `parseAgmarknetDate`) are preserved without shifting dates to `today`.
- **No Fabricated Ingestion Runs**: `ingestion_runs` logs actual upstream responses, including real failures. Verified live in PostgreSQL (`ingestion_runs` IDs 1–2 logged `FAILED` when `api.data.gov.in` returned `HTTP 429`; IDs 3–4 logged `SUCCESS` after ingesting 30 real records each, bringing live verified filings to **60**).
- **Strict Validation Invariants**: `validateAndNormalizeAgmarknetRow()` rejects missing dates, non-positive modal prices, or violated order (`minPrice <= modalPrice <= maxPrice`), and normalizes units accurately (`QUINTAL`, `KG`, `TONNE`).

## 3. Canonical Market Comparison & Calculator Integrity

- `compareMarkets()` in `server/services/comparisonService.ts` shares one engine between `/api/v1/prices/compare` and `/api/v1/voice/query`.
- Only records sharing identical **commodity**, **variety**, **reporting date**, **measurement unit**, and non-demo provenance are grouped together; mismatched or missing yards are explicitly surfaced in `omittedMandis`.
- Replaced fixed `50 Qtl` assumptions with user-configurable inputs (`quantityQtl`, `distanceKm`, `transportRatePerQtl` / `transportRatePerKm`, `loadingPerQtl`, `unloadingPerQtl`, `marketFeePercent`, `estimatedSellingPricePerQtl`) and explicit non-guaranteed estimation disclaimers.

## 4. Live Weather & Crop Reference Separation

- Removed hardcoded temperatures; `weatherClient.ts` proxies `api.open-meteo.com` server-side with `observedAt`, `fetchedAt`, `stale`, and explicit unavailable UI banners (`AgriWeatherCalendar.tsx`).
- Verified live Ludhiana weather observation returned `10.1°C`, `95%` humidity, `0 mm` rain, `2.8 km/h` wind (`Clear Sky`).
- Seasonal crop-stage calendars and Crop Encyclopedia advisories display ICAR/SAU context alongside Soil Health Card & CIB&RC/KVK chemical-safety guidance.
