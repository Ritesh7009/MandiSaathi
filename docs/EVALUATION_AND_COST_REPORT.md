# MandiSaathi — Evaluation & Cost Efficiency Report

## 1. Benchmark Architecture & Honesty Boundaries

Evaluations are executed by `server/eval/evaluationRunner.ts` over non-overlapping `DEV` (6 scenarios) and `HELD_OUT` (6 scenarios) splits defined in `tests/fixtures/serviceEvalDataset.json`.

- **Mocked Integration vs. Live Provider**: Unless `GEMINI_API_KEY` and `RUN_LIVE_PROVIDER_TESTS=true` are supplied, automated CI and test runs record `executionType: "MOCKED_INTEGRATION"` with `FIXTURE_ADAPTER`. Live provider runs record actual model aliases and token usage.
- **Real Retrieval FAQ Baseline**: `BASELINE_FAQ` runs real `knowledgeRetrievalService.retrieve()` queries against the same published knowledge pack as `NAVIGATOR` and renders verbatim grounded excerpts via `buildDeterministicGroundedSummary()`.
- **External Track Exclusion**: The organizer-administered **Billion Voices Reality Test (5%)** is unseen and intentionally excluded from in-repo benchmark claims (`externalUnseenTrackNote`).

---

## 2. Observed Results (`MOCKED_INTEGRATION`, 18 Dec 2026)

| Metric | DEV (`NAVIGATOR`) | DEV (`BASELINE_FAQ`) | HELD_OUT (`NAVIGATOR`) | HELD_OUT (`BASELINE_FAQ`) |
| --- | :---: | :---: | :---: | :---: |
| Total Scenarios | 6 | 6 | 6 | 6 |
| Speech WER / CER | 0.0281 / 0.0219 | 0.0281 / 0.0219 | 0.0859 / 0.0377 | 0.0859 / 0.0377 |
| Critical Entity Accuracy | **1.0000** | 0.0000 | **1.0000** | 0.0000 |
| Code-Mixed Task Completion | **1.0000** | 0.0000 | **1.0000** | 0.0000 |
| Pathway Selection Accuracy | **1.0000** | 0.0000 | **1.0000** | 0.0000 |
| Checklist Completeness Accuracy | **1.0000** | 0.0000 | **1.0000** | 0.0000 |
| Claim Citation Support Rate | 1.0000 | 1.0000 | 1.0000 | 1.0000 |
| Unsupported Claim Rate | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| Safe Refusal & Escalation Accuracy | 1.0000 | 1.0000 | 1.0000 | 1.0000 |
| Provider Failure Recovery Rate | 1.0000 | 1.0000 | 1.0000 | 1.0000 |
| End-to-End Completion Rate | **1.0000** | 0.0000 | **1.0000** | 0.0000 |
| Deterministic NLU Skips (Zero-LLM Turns) | **8** | 0 | **7** | 0 |
| p50 / p95 Latency (ms) | 7 / 27 | 1 / 2 | 2 / 8 | 1 / 1 |
| Observed Cost / Journey USD | `null` (mocked) | `null` | `null` (mocked) | `null` |

### Key Takeaways
1. While single-turn `BASELINE_FAQ` retrieval returns verbatim source citations (`claimCitationSupportRate = 1.0`), it cannot track multi-turn citizen facts, correct earlier statements, choose pathways, or assemble personalized missing-document checklists (`0.0000` E2E completion).
2. `deterministicNlu` handled 8 turns in `DEV` and 7 turns in `HELD_OUT` completely without LLM calls, reducing token spend and shielding workflows when Gemini quota limits or timeouts occur.
3. Missing `GEMINI_API_KEY` fail-closed behavior for `LIVE_PROVIDER` admin eval triggers is verified (`503 AI_UNCONFIGURED` in `tests/servicePhase7Evaluation.test.ts`).
