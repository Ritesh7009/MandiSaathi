# MandiSaathi — Security & Privacy Remediation Report

## 1. Speech & Conversational Input Integrity

- **Server-Issued Voice Drafts (`DRF-*`)**: `POST /api/v1/service/sessions/:id/turns/voice` performs transient in-RAM Gnani AI STT (never persisting raw audio to disk, database, or logs), scrubs sensitive digits (Aadhaar, PAN, IFSC, phone/account numbers), and issues a short-lived, single-use `draftId`.
- **Anti-Spoofing Binding**: `POST /api/v1/service/sessions/:id/turns/message` ignores any client-submitted `providerConfidence` and binds `VOICE_STT` input provenance + authentic confidence strictly to a valid, unconsumed `draftId` belonging to the active session. Expired, replayed, or forged `draftId` values fail cleanly with `400 INVALID_VOICE_DRAFT`.

---

## 2. Session Isolation, Caching & Request Hardening

- **Private Response Headers**: All `/api/v1/service/sessions`, `/api/v1/service/cases`, and `/api/v1/service/admin` endpoints attach `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, and `Expires: 0`.
- **Service Worker Exclusion (`frontend/public/sw.js`)**: All Citizen Service Navigator private, case, knowledge, and admin endpoints are explicitly bypassed (`never cached`) by the PWA service worker.
- **Schema Validation & Sanitized Error Handling**: Request bodies are validated via Zod (`ConfirmedTurnBodySchema`, `PatchFactsBodySchema`, `ConfirmBodySchema`, `EscalateBodySchema`, `CreateSessionBodySchema`). Route errors propagate through `asyncHandler` into a global JSON error handler that converts malformed JSON payloads to `400 INVALID_JSON` without leaking stack traces.
- **Rate Limiting**: Per-session turn throttling (`25` turns/window via `perSessionTurnRateLimiter`) and IP voice rate limiting protect all conversational, escalation, and admin endpoints.

---

## 3. Workflow Integrity & Concurrency Safety

- **Optimistic Version Locks (`409 VERSION_CONFLICT`)**: Every state transition (`turns/message`, `patchFacts`, `confirm`, `escalate`) verifies `expectedVersion === session.version` inside database transactions (`CONCURRENT_MODIFICATION` -> `409`).
- **Idempotency Keys**: `Idempotency-Key` headers deduplicate retries and reject conflicting payload reuse with `409 IDEMPOTENCY_CONFLICT`.
- **Strict Stage Gating**: Premature Case File generation before `USER_CONFIRMATION` (or with missing/ambiguous required checklist items) is blocked server-side (`400`/`409`).

---

## 4. Claim Verification Hardening (`claimVerificationService.ts`)

Generated grounded replies undergo deterministic post-verification against retrieved approved chunks:
- Strips prompt-injection directives (`ignore previous instructions`, `system:`, etc.).
- Verifies verbatim anchor presence, numeric & date preservation (`MSP`, quintal rates, exact dates), and modality preservation (`mandatory/must/required` vs `optional`).
- Rejects polarity inversions (missing `"not"`/`"no"` negations), detects omitted conditional clauses (`when`, `unless`, `if`, `subject to`), and flags conflicting passages so citizens never receive fabricated approvals.
