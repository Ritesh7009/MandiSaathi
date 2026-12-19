# MandiSaathi — Evaluation & Cost Efficiency Report

## 1. Benchmark Architecture & Honesty Boundaries

Evaluations are executed by `server/eval/evaluationRunner.ts` over non-overlapping `DEV` and `HELD_OUT` splits in `tests/fixtures/serviceEvalDataset.json`.

- **Targets vs. Measured Results**: Competition targets (e.g., pathway >= 95%, critical extraction >= 95%, checklist >= 98%, claim citation = 100%, safe refusal >= 95%, E2E >= 90%, unsupported claims = 0%) are *engineering targets*, never misrepresented as live real-world benchmarks.
- **Passbook-vs-DBT Safety Guard Enforced**: Fixture utterances intending `hasAadhaarSeededBankAccountReady = true` now explicitly state DBT seeding (`DBT` / `DBT-सीडेड` / `DBT-ਸੀਡ`) because ambiguous `"bank passbook"` statements are now strictly flagged for clarification instead of auto-confirming DBT seeding.
- **Speech Separation**: Transcript-only evaluations report `speechEvaluationSource: "TRANSCRIPT_FIXTURES_ONLY"` and `sttLatencyP50Ms: null`. `audioMode: "LIVE_GNANI_STT"` strictly refuses execution without `GNANI_API_KEY`.
- **External Track Exclusion**: The organizer-administered **Billion Voices Reality Test (5%)** is unseen and excluded from in-repo benchmark claims.

---

## 2. CI Fix & Verified Test Suite (19 Dec 2026)

- **P0 CI Root Cause Fixed (`vitest.config.ts`)**: `vitest.config.ts` hardcoded `frontend/node_modules`, causing `tests/frontendComponents.test.tsx` and `tests/servicePhase6Frontend.test.tsx` to fail to resolve React in GitHub Actions where `npm ci` hoists all workspace packages to root `node_modules/`. Fixed with dynamic `createRequire` resolution across `frontend/package.json` and root `package.json` plus `resolve.dedupe`.
- **Verified Checks**:
  - `npm ci --dry-run --no-audit --no-fund`: **exit 0**.
  - `npm run db:migrate:check`: **0 unapproved destructive statements** (2 SQL migrations).
  - `npx tsc --noEmit -p tsconfig.json`: **0 errors**.
  - `npx tsc --noEmit -p frontend/tsconfig.json` (`lint_applet`): **0 errors**.
  - `compile_applet` (production build): **succeeded**.
  - `npm test` (`vitest run`): **13 passed files, 1 skipped (`tests/live/geminiAndGnaniIntegration.test.ts`), 57 passed tests, 0 failed**.
- **Newly Verified Scenarios (`tests/serviceFinalStabilization.test.ts` — 9/9 passed)**:
  - 6-fact single Hinglish utterance (`"Meri khud ki zameen Punjab mein Ludhiana district mein hai. Mujhe gehu mandi mein bechna hai. Aadhaar linked mobile ready hai, lekin jamabandi nahi hai."`).
  - Hindi missing land record (`"मेरे पास जमीन का रिकॉर्ड नहीं है।"`).
  - Passbook possession vs. DBT seeding ambiguity guard (`"I have a bank passbook."` -> `undefined` + clarification prompt).
  - Scenario F authority boundary refusal (`"Am I definitely eligible?"` -> calm limited-authority refusal + Helpdesk/CSC guidance).
  - Alternate organizer-configured journey (`ORG_SOIL_TEST_2026`), concurrent confirm race (`[201, 409]`), atomic PostgreSQL budget ledger, `LIVE_GNANI_STT` refusal, printable A4 HTML, and `"What is the price of jeera in Jeera Mandi Jodhpur?"` voice regression.
- **Open Limitations**:
  - `GEMINI_API_KEY` is not configured in this workspace runtime (`geminiNluConfigured: false`); live Gemini model availability (`gemini-3.1-flash-lite`, `gemini-4-hydrogen`, `gemini-embedding-2`) and live token/cost benchmarks cannot be measured here.
  - Real consented speech audio files for live Gnani STT WER evaluation (~110 scenarios) are not bundled in the repository and must not be fabricated.
