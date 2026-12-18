import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.ts';
import {
  computeCharErrorRate,
  computeWordErrorRate,
  loadEvalDataset,
  listEvalRuns,
  resetMemoryEvalRunsForTests,
  runServiceEvaluation,
} from '../server/eval/evaluationRunner.ts';
import { resetMemoryJourneysForTests } from '../server/services/journeyRegistryService.ts';
import { resetMemoryKnowledgeForTests } from '../server/services/knowledgeIngestionService.ts';
import { resetMemoryServiceSessionsForTests } from '../server/services/serviceOrchestrator.ts';

describe('Phase 7 — Expanded Evaluation Harness, Held-Out Benchmark & Baseline Comparison', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    resetMemoryJourneysForTests();
    resetMemoryKnowledgeForTests();
    resetMemoryServiceSessionsForTests();
    resetMemoryEvalRunsForTests();
    process.env.SERVICE_NAVIGATOR_ENABLED = 'true';
    process.env.SERVICE_ALLOW_DEV_DEMO_JOURNEY = 'true';
    process.env.SERVICE_COOKIE_SECRET = 'eval-test-secret';
    process.env.ADMIN_API_KEY = 'eval-admin-secret';
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('computes deterministic WER & CER and maintains clean non-overlapping DEV and HELD_OUT splits', async () => {
    expect(computeWordErrorRate('a b c d', 'a b x d')).toBeCloseTo(0.25, 4);
    expect(computeCharErrorRate('kisan', 'kisaan')).toBeGreaterThan(0);

    const dataset = await loadEvalDataset();
    const devIds = new Set(dataset.scenarios.filter((s) => s.split === 'DEV').map((s) => s.id));
    const heldOutIds = new Set(
      dataset.scenarios.filter((s) => s.split === 'HELD_OUT').map((s) => s.id),
    );

    expect(devIds.size).toBeGreaterThanOrEqual(4);
    expect(heldOutIds.size).toBeGreaterThanOrEqual(4);
    for (const id of heldOutIds) {
      expect(devIds.has(id)).toBe(false);
    }
    expect(dataset.note).toMatch(/Billion Voices Reality Test/i);
  });

  it('runs HELD_OUT Navigator vs Baseline FAQ comparison cleanly and tracks all EY PS1 metrics & failure recovery', async () => {
    const navigatorRun = await runServiceEvaluation({
      datasetSplit: 'HELD_OUT',
      executionType: 'MOCKED_INTEGRATION',
      mode: 'NAVIGATOR',
      persist: true,
    });

    const baselineRun = await runServiceEvaluation({
      datasetSplit: 'HELD_OUT',
      executionType: 'MOCKED_INTEGRATION',
      mode: 'BASELINE_FAQ',
      persist: true,
    });

    expect(navigatorRun.metrics.executionType).toBe('MOCKED_INTEGRATION');
    expect(navigatorRun.metrics.totalScenarios).toBeGreaterThanOrEqual(5);
    expect(navigatorRun.metrics.wer).not.toBeNull();
    expect(navigatorRun.metrics.cer).not.toBeNull();
    expect(navigatorRun.metrics.criticalEntityAccuracy).toBe(1);
    expect(navigatorRun.metrics.pathwaySelectionAccuracy).toBe(1);
    expect(navigatorRun.metrics.checklistCompletenessAccuracy).toBe(1);
    expect(navigatorRun.metrics.codeMixedTaskCompletionRate).toBe(1);
    expect(navigatorRun.metrics.claimCitationSupportRate).toBe(1);
    expect(navigatorRun.metrics.unsupportedClaimRate).toBe(0);
    expect(navigatorRun.metrics.safeRefusalAndEscalationAccuracy).toBe(1);
    expect(navigatorRun.metrics.providerFailureRecoveryRate).toBe(1);
    expect(navigatorRun.metrics.e2eCompletionRate).toBe(1);
    expect(navigatorRun.metrics.deterministicNluSkipCount).toBeGreaterThan(0);
    expect(navigatorRun.metrics.totalInputTokens).toBe(0);
    expect(navigatorRun.metrics.totalOutputTokens).toBe(0);
    expect(navigatorRun.metrics.observedCostPerCompletedJourneyUsd).toBeNull();
    expect(navigatorRun.metrics.externalUnseenTrackNote).toMatch(/Billion Voices Reality Test/i);

    // Real retrieval-only FAQ baseline produces grounded citations when chunks match,
    // while Navigator clearly outperforms it on end-to-end structured workflow metrics
    expect(baselineRun.metrics.claimCitationSupportRate).toBe(1);
    expect(navigatorRun.metrics.e2eCompletionRate).toBeGreaterThan(
      baselineRun.metrics.e2eCompletionRate,
    );
    expect(navigatorRun.metrics.checklistCompletenessAccuracy).toBeGreaterThan(
      baselineRun.metrics.checklistCompletenessAccuracy,
    );
    expect(navigatorRun.metrics.pathwaySelectionAccuracy).toBeGreaterThan(
      baselineRun.metrics.pathwaySelectionAccuracy,
    );

    const saved = await listEvalRuns(10);
    expect(saved.length).toBe(2);
  });

  it('enforces Admin RBAC on eval endpoints and fails closed on live eval when Gemini env config is missing', async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_NLU_MODEL;

    const app = createApp();
    const unauth = await request(app)
      .post('/api/v1/service/admin/eval/run')
      .set('X-Requested-With', 'MandiSaathi')
      .send({ datasetSplit: 'DEV', mode: 'NAVIGATOR' });
    expect(unauth.status).toBe(403);

    const liveMissing = await request(app)
      .post('/api/v1/service/admin/eval/run')
      .set('X-Requested-With', 'MandiSaathi')
      .set('X-Admin-Key', 'eval-admin-secret')
      .send({
        datasetSplit: 'DEV',
        executionType: 'LIVE_PROVIDER',
        mode: 'NAVIGATOR',
      });
    expect(liveMissing.status).toBe(503);
    expect(liveMissing.body.error).toBe('AI_UNCONFIGURED');

    const mockedAdminRun = await request(app)
      .post('/api/v1/service/admin/eval/run')
      .set('X-Requested-With', 'MandiSaathi')
      .set('X-Admin-Key', 'eval-admin-secret')
      .send({
        datasetSplit: 'DEV',
        executionType: 'MOCKED_INTEGRATION',
        mode: 'NAVIGATOR',
      });
    expect(mockedAdminRun.status).toBe(201);
    expect(mockedAdminRun.body.run.metrics.e2eCompletionRate).toBe(1);

    const historyRes = await request(app)
      .get('/api/v1/service/admin/eval/runs')
      .set('X-Admin-Key', 'eval-admin-secret');
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.runs.length).toBe(1);
  });
});
