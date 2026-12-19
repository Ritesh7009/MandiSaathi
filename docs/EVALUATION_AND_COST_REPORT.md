# MandiSaathi — Evaluation & Cost Efficiency Report

## 1. Benchmark Architecture & Honesty Boundaries

Evaluations are executed by `server/eval/evaluationRunner.ts` over non-overlapping `DEV` and `HELD_OUT` splits in `tests/fixtures/serviceEvalDataset.json` (expanded with `dev_family_land_ambiguity`, `held_language_switch_hi_en_pa`, and `held_interrupted_short_utterance`).

- **Mocked Integration vs. Live Provider**: Automated CI and test runs record `executionType: "MOCKED_INTEGRATION"` with `FIXTURE_ADAPTER`. Live provider runs require `GEMINI_API_KEY` (`503 AI_UNCONFIGURED` otherwise).
- **Speech Evaluation Separation**: Transcript-only evaluations report `speechEvaluationSource: "TRANSCRIPT_FIXTURES_ONLY"` and `sttLatencyP50Ms: null`. `audioMode: "LIVE_GNANI_STT"` strictly refuses to run without `GNANI_API_KEY` and tracks `speechCorrectionFrequency`, `sttLatencyP50Ms`, and `sttLatencyP95Ms`.
- **Real Retrieval FAQ Baseline**: `BASELINE_FAQ` executes live `knowledgeRetrievalService.retrieve()` queries against the published pack using `buildDeterministicGroundedSummary()`.
- **External Track Exclusion**: The organizer-administered **Billion Voices Reality Test (5%)** is unseen and intentionally excluded from in-repo benchmark claims.

---

## 2. Final Stabilization Fix & Verification (19 Dec 2026)

- **Root Cause Found & Fixed**: `server/eval/evaluationRunner.ts` originally sampled `budgetBefore` before configuring the synthetic eval `GEMINI_API_KEY` and sampled `budgetAfter` after restoring it, causing `deterministicNluSkipCount` to diff mismatched `accountScope` rows (`0`). Fixed by sampling both snapshots inside the active eval `accountScope`.
- **Test Suite Evidence**:
  - `npm run db:migrate:check`: **0 unapproved destructive statements** (2 SQL migrations).
  - `npx tsc --noEmit -p tsconfig.json`: **0 errors**.
  - `npx tsc --noEmit -p frontend/tsconfig.json`: **0 errors**.
  - `npm test` (`vitest run`): **13 passed files, 1 skipped (`tests/live/geminiAndGnaniIntegration.test.ts`), 55 passed tests, 0 failed**.
  - `tests/serviceFinalStabilization.test.ts`: verified atomic budget ledger concurrency/rollover/isolation/missing-usage, English/Hindi/Hinglish/Punjabi ownership & tenant extraction, ambiguous family land & negation gating, concurrent confirm race (`[201, 409]`), alternate organizer-configured journey (`ORG_SOIL_TEST_2026`), humanized printable HTML, `LIVE_GNANI_STT` refusal, and `"What is the price of jeera in Jeera Mandi Jodhpur?"` voice regression.
  - `tests/servicePhase7Evaluation.test.ts`: passed **3/3** with `e2eCompletionRate: 1`, `deterministicNluSkipCount > 0`, `providerFailureRecoveryRate: 1`, `claimCitationSupportRate: 1`, `unsupportedClaimRate: 0`, and `observedCostPerCompletedJourneyUsd: null` (mocked; zero fabricated cost).

---

## 3. Baseline Reference Results (`MOCKED_INTEGRATION`)

| Metric | `NAVIGATOR` (`DEV` / `HELD_OUT`) | `BASELINE_FAQ` (`DEV` / `HELD_OUT`) |
| --- | :---: | :---: |
| Critical Entity Accuracy | **1.0000** | 0.0000 |
| Code-Mixed Task Completion | **1.0000** | 0.0000 |
| Pathway Selection Accuracy | **1.0000** | 0.0000 |
| Checklist Completeness Accuracy | **1.0000** | 0.0000 |
| Claim Citation Support Rate | 1.0000 | 1.0000 |
| Unsupported Claim Rate | 0.0000 | 0.0000 |
| Safe Refusal & Escalation Accuracy | 1.0000 | 1.0000 |
| Provider Failure Recovery Rate | 1.0000 | 1.0000 |
| End-to-End Completion Rate | **1.0000** | 0.0000 |
| Speech Evaluation Source | `TRANSCRIPT_FIXTURES_ONLY` | `TRANSCRIPT_FIXTURES_ONLY` |
| Observed Cost / Journey USD | `null` (mocked) | `null` |
