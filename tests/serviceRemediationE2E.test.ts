import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.ts';
import * as gnaniClient from '../server/integrations/gnaniClient.ts';
import {
  getGeminiBudgetStatus,
  resetGeminiBudgetForTests,
} from '../server/integrations/geminiClient.ts';
import { resetMemoryJourneysForTests } from '../server/services/journeyRegistryService.ts';
import { resetMemoryKnowledgeForTests } from '../server/services/knowledgeIngestionService.ts';
import {
  buildKnowledgeCacheKey,
  clearKnowledgeResponseCacheForTests,
  getCachedKnowledgeExplanation,
  setCachedKnowledgeExplanation,
} from '../server/services/knowledgeRetrievalService.ts';
import { resetMemoryServiceSessionsForTests } from '../server/services/serviceOrchestrator.ts';

describe('EY Techathon PS1 Final Remediation — End-to-End Integration', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    resetMemoryJourneysForTests();
    resetMemoryKnowledgeForTests();
    resetMemoryServiceSessionsForTests();
    resetGeminiBudgetForTests();
    clearKnowledgeResponseCacheForTests();
    process.env.SERVICE_NAVIGATOR_ENABLED = 'true';
    process.env.SERVICE_ALLOW_DEV_DEMO_JOURNEY = 'true';
    process.env.SERVICE_COOKIE_SECRET = 'e2e-remediation-secret';
    process.env.ADMIN_API_KEY = 'e2e-admin-secret';
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...savedEnv };
  });

  it('executes complete 10-step voice-first citizen journey cleanly without GEMINI_API_KEY, enforces draftId + version locks + idempotency + erasure', async () => {
    vi.spyOn(gnaniClient, 'isGnaniConfigured').mockReturnValue(true);
    vi.spyOn(gnaniClient, 'transcribeWithGnani').mockResolvedValue({
      ok: true,
      transcript:
        'मैं पंजाब के लुधियाना जिले से हूँ, गेहूँ बेचना है, मेरा आधार 1234 5678 9012 लिंक्ड मोबाइल तैयार है और अपनी जमीन की जमाबंदी है।',
      detectedLanguage: 'hi',
      providerConfidence: 0.91,
      sttLatencyMs: 120,
      statusCode: 200,
    });

    const app = createApp();
    const agent = request.agent(app);

    // 1. Discover journey
    const journeysRes = await agent.get('/api/v1/service/journeys');
    expect(journeysRes.status).toBe(200);
    expect(journeysRes.body.journeys[0].journeyCode).toBe('DEV_FARMER_PROCUREMENT_REGISTRATION');

    // 2. Start session + verify no-store header
    const startRes = await agent
      .post('/api/v1/service/sessions')
      .set('X-Requested-With', 'MandiSaathi')
      .send({ journeyCode: 'DEV_FARMER_PROCUREMENT_REGISTRATION', language: 'hi' });
    expect(startRes.status).toBe(201);
    expect(startRes.headers['cache-control']).toContain('no-store');
    const sessionId = startRes.body.snapshot.sessionPublicId as string;
    let version = startRes.body.snapshot.version as number;

    // 3. Voice draft -> server draftId + Aadhaar digit scrubbing
    const fakeWav = Buffer.alloc(6000, 1);
    const voiceRes = await agent
      .post(`/api/v1/service/sessions/${sessionId}/turns/voice`)
      .set('X-Requested-With', 'MandiSaathi')
      .attach('audio', fakeWav, { filename: 'farmer.wav', contentType: 'audio/wav' })
      .field('language', 'hi');
    expect(voiceRes.status).toBe(200);
    expect(voiceRes.body.draftId).toMatch(/^DRF-/);
    expect(voiceRes.body.transcript).not.toContain('1234 5678 9012');
    expect(voiceRes.body.requiresUserConfirmation).toBe(true);
    const serverDraftId = voiceRes.body.draftId as string;

    // 4. Forged draftId rejected cleanly
    const forgedDraftRes = await agent
      .post(`/api/v1/service/sessions/${sessionId}/turns/message`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-forged-1')
      .send({
        text: voiceRes.body.transcript,
        language: 'hi',
        expectedVersion: version,
        confirmedByUser: true,
        draftId: 'DRF-FORGED1234',
        providerConfidence: 0.99,
      });
    expect(forgedDraftRes.status).toBe(400);
    expect(forgedDraftRes.body.error).toBe('INVALID_VOICE_DRAFT');

    // 5. Submit confirmed voice draft (zero Gemini calls via deterministicNlu!)
    const budgetBefore = await getGeminiBudgetStatus();
    const confirmVoiceRes = await agent
      .post(`/api/v1/service/sessions/${sessionId}/turns/message`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-voice-1')
      .send({
        text: voiceRes.body.transcript,
        language: 'hi',
        expectedVersion: version,
        confirmedByUser: true,
        draftId: serverDraftId,
        providerConfidence: 0.11, // spoofed low confidence ignored in favor of server draft 0.91
      });
    expect(confirmVoiceRes.status).toBe(200);
    expect(confirmVoiceRes.headers['cache-control']).toContain('no-store');
    const budgetAfter = await getGeminiBudgetStatus();
    expect(budgetAfter.deterministicSkips).toBeGreaterThan(budgetBefore.deterministicSkips);
    expect(budgetAfter.requestsUsed).toBe(budgetBefore.requestsUsed);

    const turn1 = confirmVoiceRes.body.snapshot.turns[0];
    expect(turn1.inputMode).toBe('VOICE_STT');
    expect(turn1.providerConfidence).toBe(0.91);
    expect(confirmVoiceRes.body.snapshot.collectedFacts.state.value).toBe('Punjab');
    expect(confirmVoiceRes.body.snapshot.collectedFacts.district.value).toBe('Ludhiana');
    expect(confirmVoiceRes.body.snapshot.collectedFacts.cropType.value).toBe('Wheat');
    expect(confirmVoiceRes.body.snapshot.collectedFacts.cultivatorType.value).toBe('OWNER');
    version = confirmVoiceRes.body.snapshot.version as number;

    // Reusing consumed draftId fails
    const replayDraftRes = await agent
      .post(`/api/v1/service/sessions/${sessionId}/turns/message`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-voice-replay-draft')
      .send({
        text: 'hello',
        language: 'hi',
        expectedVersion: version,
        confirmedByUser: true,
        draftId: serverDraftId,
      });
    expect(replayDraftRes.status).toBe(400);
    expect(replayDraftRes.body.error).toBe('INVALID_VOICE_DRAFT');

    // 6. Premature case file confirmation blocked while bank DBT passbook missing
    const prematureConfirm = await agent
      .post(`/api/v1/service/sessions/${sessionId}/confirm`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-premature-confirm')
      .send({ expectedVersion: version });
    expect([400, 409]).toContain(prematureConfirm.status);

    // 7. Ask requirement question while GEMINI_API_KEY is unset -> falls back cleanly to approved document excerpts
    const askRes = await agent
      .post(`/api/v1/service/sessions/${sessionId}/turns/message`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-ask-1')
      .send({
        text: 'Why is DBT bank passbook needed?',
        language: 'en',
        expectedVersion: version,
        confirmedByUser: true,
      });
    expect(askRes.status).toBe(200);
    expect(askRes.body.citations.length).toBeGreaterThan(0);
    expect(askRes.body.assistantReply).toMatch(/Direct Benefit Transfer|NPCI|passbook/i);
    version = askRes.body.snapshot.version as number;

    // 8. Complete remaining slot via PATCH /facts & test optimistic version lock
    const stalePatchRes = await agent
      .patch(`/api/v1/service/sessions/${sessionId}/facts`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-stale-patch')
      .send({
        updates: { hasAadhaarSeededBankAccountReady: true },
        expectedVersion: version - 1,
      });
    expect(stalePatchRes.status).toBe(409);
    expect(stalePatchRes.body.error).toBe('VERSION_CONFLICT');

    const patchRes = await agent
      .patch(`/api/v1/service/sessions/${sessionId}/facts`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-good-patch')
      .send({
        updates: { hasAadhaarSeededBankAccountReady: true },
        expectedVersion: version,
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.snapshot.readinessSummary.readinessStatus).toBe(
      'SELF_REPORTED_READY_FOR_SUBMISSION',
    );
    version = patchRes.body.snapshot.version as number;

    // 9. Confirm Case File with Idempotency-Key + Printable HTML check
    const caseRes = await agent
      .post(`/api/v1/service/sessions/${sessionId}/confirm`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-case-final')
      .send({ expectedVersion: version });
    expect(caseRes.status).toBe(201);
    expect(caseRes.body.caseFile.caseReference).toMatch(/^CASE-/);
    const caseRef = caseRes.body.caseFile.caseReference as string;
    version = caseRes.body.snapshot.version as number;

    const replayCaseRes = await agent
      .post(`/api/v1/service/sessions/${sessionId}/confirm`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-case-final')
      .send({ expectedVersion: version - 1 });
    expect(replayCaseRes.status).toBe(201);
    expect(replayCaseRes.body.replayedFromIdempotency).toBe(true);

    const htmlRes = await agent.get(`/api/v1/service/cases/${caseRef}?format=printable`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers['cache-control']).toContain('no-store');
    expect(htmlRes.text).toContain(caseRef);
    expect(htmlRes.text).toMatch(/NOT an official government/i);

    // 10. Escalate (verifying version conflict + idempotency) -> Revoke -> Delete
    const staleEscalateRes = await agent
      .post(`/api/v1/service/sessions/${sessionId}/escalate`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-esc-stale')
      .send({ reason: 'Need CSC assistance', expectedVersion: version - 1 });
    expect(staleEscalateRes.status).toBe(409);

    const escRes = await agent
      .post(`/api/v1/service/sessions/${sessionId}/escalate`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-esc-valid')
      .send({ reason: 'Need CSC assistance', expectedVersion: version });
    expect(escRes.status).toBe(201);
    expect(escRes.body.snapshot.currentStage).toBe('ESCALATED');

    const delRes = await agent
      .delete(`/api/v1/service/sessions/${sessionId}`)
      .set('X-Requested-With', 'MandiSaathi');
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);

    const afterDeleteRes = await agent.get(`/api/v1/service/sessions/${sessionId}`);
    expect([401, 404, 410]).toContain(afterDeleteRes.status);
  });

  it('stores and safely serves cached grounded knowledge explanations without repeating LLM calls', () => {
    const key = buildKnowledgeCacheKey({
      journeyCode: 'DEV_FARMER_PROCUREMENT_REGISTRATION',
      packId: 1,
      language: 'en',
      normalizedQuestion: 'What land record is required?',
      chunkIds: [3],
    });
    expect(getCachedKnowledgeExplanation(key)).toBeNull();
    setCachedKnowledgeExplanation(key, {
      safeReplyText: 'Keep an up-to-date Jamabandi or Khatauni extract.',
      claimVerifications: [],
      citations: [],
      allSupported: true,
    });
    const hit = getCachedKnowledgeExplanation(key);
    expect(hit).not.toBeNull();
    expect(hit?.safeReplyText).toContain('Jamabandi');
  });
});
