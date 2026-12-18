# Security & Dependency Audit Report

**Project:** MandiSaathi  
**Audit Date:** 2026-12-17  
**Auditor Role:** Application Security & Infrastructure Audit  

---

## 1. HTTP Security Headers & Transport Controls

Verified in `server/middleware/security.ts` (`securityHeadersMiddleware`) and tested via Supertest (`tests/securityAndComplaints.test.ts`):

- **`X-Powered-By`**: Explicitly disabled (`app.disable('x-powered-by')`) — verified absent in HTTP responses.
- **`X-Content-Type-Options`**: `nosniff` enforced on all responses.
- **`X-Frame-Options`**: `SAMEORIGIN` enforced (compatible with embedded AI Studio iframe previews while blocking third-party framing).
- **`Referrer-Policy`**: `strict-origin-when-cross-origin`.
- **`Permissions-Policy`**: `microphone=(self), geolocation=()` (restricts microphone capture strictly to same-origin user actions and disables unused geolocation access).
- **`Content-Security-Policy`**: Enforces `default-src 'self'`, `base-uri 'self'`, `object-src 'none'`, explicit allowlists for Google Identity/Firebase SDK endpoints (`identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `accounts.google.com`, `*.firebaseapp.com`), and `worker-src 'self'`.
- **Reverse Proxy Trust**: `app.set('trust proxy', 1)` with IPv6-mapped IPv4 normalization (`normalizeClientIp`) for accurate client rate limiting.

---

## 2. CORS Allowlist Enforcement

Verified in `server/middleware/security.ts` (`corsMiddleware`) and tested via Supertest:

- Allows only:
  1. Same-host requests (`Origin` host equals `Host` / `X-Forwarded-Host`),
  2. Origins explicitly listed in `ENV.CORS_ALLOWED_ORIGINS`, or
  3. Localhost/127.0.0.1 origins exclusively outside production (`!ENV.IS_PROD`).
- Disallowed `OPTIONS` preflight requests return **HTTP `403 Forbidden`**; disallowed non-preflight requests receive no `Access-Control-Allow-Origin` header (`Vary: Origin` only emitted for valid origins).
- Permitted headers: `Content-Type, Authorization, X-Admin-Key, X-Tracking-Token, X-Watchlist-Key`.

---

## 3. Authentication, Admin Authorization & Fail-Closed Design

Verified in `src/lib/firebase-admin.ts`, `src/middleware/auth.ts`, and `server/middleware/security.ts`:

- **Firebase ID Token Verification (`requireAuth`, `optionalAuth`)**:
  - Uses `firebase-admin/auth` (`adminAuth.verifyIdToken(token)`).
  - Never falls back to decoding unverified JWT payloads; unconfigured or invalid tokens fail closed (`HTTP 401`).
  - `POST /api/v1/auth/session` requires verified Firebase Bearer authentication.
- **Administrative Access (`isAdminRequest`)**:
  - Grants admin authority either via a verified Firebase user whose email matches `ADMIN_EMAILS` (configured via environment, default owner allowlist) OR via timing-safe comparison (`crypto.timingSafeEqual`) against `ENV.ADMIN_API_KEY` from header `X-Admin-Key`.
  - Unauthenticated calls to `GET /api/v1/complaints` and `PATCH /api/v1/complaints/:ref/status` fail closed with **HTTP `403 Forbidden`**.

---

## 4. Grievance Privacy, Credential Hashing & Input Validation

Verified in `server/services/complaintService.ts` and `server/app.ts`:

- **Tracking Credentials**: Farmers receive a 40-character hex `trackingToken` (`crypto.randomBytes(20)`) **only once** at `POST /api/v1/complaints` (`201 Created`). Only the SHA-256 hash (`trackingTokenHash`) is stored in Cloud SQL (`complaints.tracking_token_hash`).
- **Lookup & Deletion**: `GET /api/v1/complaints/:ref` and `DELETE /api/v1/complaints/:ref` require matching `X-Tracking-Token` (verified via SHA-256 hash) or verified admin identity. Unauthenticated requests return `403`; mismatched credentials return `404`. Subsequent `GET` responses never re-emit `trackingToken`.
- **PII Masking**: Non-admin complaint responses mask `farmerPhone` to last 4 digits (`******3210`).
- **Duplicate Flood Prevention**: Normalized SHA-256 `submissionFingerprint` blocks duplicate submissions within a 15-minute window with **HTTP `409 Conflict`**.
- **Header & Field Sanitization**: `sanitizeHeaderString` strips CR/LF/NUL characters and caps length; JSON bodies are capped at `512kb`; descriptions are bounded (`10–2000` chars); phone numbers are regex-validated.
- **Server-Side Key Isolation**: `DATA_GOV_IN_API_KEY`, `GNANI_API_KEY`, `ADMIN_API_KEY`, and `SQL_PASSWORD` are loaded exclusively in `server/config/env.ts` and never serialized to frontend bundles or API responses.

---

## 5. Rate Limiting & Upload Guardrails

Verified in `server/middleware/security.ts` and `server/app.ts` using `SlidingMinuteRateLimiter`:

| Endpoint | Limiter | Limit | Notes |
|---|---|---|---|
| `POST /api/v1/voice/audio` | `voiceRateLimiter` | `15 req/min` per IP | Applied **before** `multer` upload buffering; max `8 MB`, single file, restricted audio MIME prefixes (`audio/`, `video/webm`, `application/octet-stream`). |
| `POST /api/v1/voice/query` | `voiceRateLimiter` | `30 req/min` per IP | Rejects empty queries and text `> 500` chars. |
| `POST /api/v1/complaints` | `complaintRateLimiter` | `10 req/min` per IP | Paired with 15-min duplicate hash guard. |
| `POST /api/v1/prices/sync` | `syncRateLimiter` | `6 req/min` per IP | Prevents upstream `data.gov.in` quota exhaustion. |
| `PUT /api/v1/watchlist` | `watchlistRateLimiter` | `30 req/min` per IP | Scoped per verified `uid` or sanitized `X-Watchlist-Key`. |

---

## 6. Dependency Vulnerability Scan (`bun audit v1.4.5`)

- Note: `npm audit --omit=dev` could not run directly because the workspace uses `bun.lock` (`ENOLOCK` without `package-lock.json`). Dependency auditing was executed via `bun audit`.
- **Result**:
  - **Production Runtime Dependencies**: `0` Critical, `0` High, `0` Moderate vulnerabilities found.
  - **Development / Build Tooling**: `1` Moderate advisory — `esbuild <=0.24.2` (`GHSA-67mh-4wv8-2f99`, dev-server request CORS exposure when running local dev bundlers) pulled transitively by dev dependencies (`drizzle-kit` / `vite` / `tsx`). It does not affect compiled production server runtime (`node server.ts` + static `frontend/dist`).
