import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.ts';
import { resetMemoryJourneysForTests } from '../server/services/journeyRegistryService.ts';
import { resetMemoryKnowledgeForTests } from '../server/services/knowledgeIngestionService.ts';
import { resetMemoryServiceSessionsForTests } from '../server/services/serviceOrchestrator.ts';

describe('Phase 5 — Service Navigator REST API, Cookie Security, Concurrency & Case File Lifecycle', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    resetMemoryJourneysForTests();
    resetMemoryKnowledgeForTests();
    resetMemoryServiceSessionsForTests();
    process.env.SERVICE_NAVIGATOR_ENABLED = 'true';
    process.env.SERVICE_ALLOW_DEV_DEMO_JOURNEY = 'true';
    process.env.SERVICE_COOKIE_SECRET = 'test-cookie-secret';
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('hides /api/v1/service/* cleanly behind 404 when SERVICE_NAVIGATOR_ENABLED is false', async () => {
    process.env.SERVICE_NAVIGATOR_ENABLED = 'false';
    const app = createApp();
    const res = await request(app).get('/api/v1/service/journeys');
    expect(res.status).toBe(404);
  });

  it('enforces HttpOnly cookie auth, CSRF headers, cross-session isolation, optimistic version locks, and idempotency', async () => {
    const app = createApp();

    // Missing CSRF header -> 403
    const noCsrf = await request(app).post('/api/v1/service/sessions').send({ language: 'hi' });
    expect(noCsrf.status).toBe(403);

    // Create session A
    const createA = await request(app)
      .post('/api/v1/service/sessions')
      .set('X-Requested-With', 'MandiSaathi')
      .send({ language: 'hi' });
    expect(createA.status).toBe(201);
    const setCookieHeader = createA.headers['set-cookie']?.[0] || '';
    expect(setCookieHeader).toContain('ms_svc_sess=');
    expect(setCookieHeader).toContain('HttpOnly');
    const cookieA = setCookieHeader.split(';')[0]!;
    const sessionAId = createA.body.snapshot.sessionPublicId;

    // Create session B
    const createB = await request(app)
      .post('/api/v1/service/sessions')
      .set('X-Requested-With', 'MandiSaathi')
      .send({ language: 'en' });
    expect(createB.status).toBe(201);
    const cookieB = (createB.headers['set-cookie']?.[0] || '').split(';')[0]!;
    const sessionBId = createB.body.snapshot.sessionPublicId;

    const ownReadB = await request(app)
      .get(`/api/v1/service/sessions/${sessionBId}`)
      .set('Cookie', [cookieB]);
    expect(ownReadB.status).toBe(200);

    // Cross-session access: cookie A trying to read session B -> 403
    const crossRead = await request(app)
      .get(`/api/v1/service/sessions/${sessionBId}`)
      .set('Cookie', [cookieA]);
    expect(crossRead.status).toBe(403);

    // Unauthenticated read without cookie -> 403
    const noCookieRead = await request(app).get(`/api/v1/service/sessions/${sessionAId}`);
    expect(noCookieRead.status).toBe(403);

    // Structured fact update with idempotency key
    const idemKey = 'idem-fact-step-1';
    const patch1 = await request(app)
      .patch(`/api/v1/service/sessions/${sessionAId}/facts`)
      .set('Cookie', [cookieA])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', idemKey)
      .send({
        expectedVersion: 1,
        updates: { state: 'Punjab', district: 'Ludhiana', cropType: 'Wheat' },
      });
    expect(patch1.status).toBe(200);
    expect(patch1.body.snapshot.version).toBe(2);
    expect(patch1.body.replayedFromIdempotency).toBe(false);

    // Idempotent replay returns exact cached state cleanly without double-incrementing version
    const patchReplay = await request(app)
      .patch(`/api/v1/service/sessions/${sessionAId}/facts`)
      .set('Cookie', [cookieA])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', idemKey)
      .send({
        expectedVersion: 1,
        updates: { state: 'Punjab', district: 'Ludhiana', cropType: 'Wheat' },
      });
    expect(patchReplay.status).toBe(200);
    expect(patchReplay.body.replayedFromIdempotency).toBe(true);
    expect(patchReplay.body.snapshot.version).toBe(2);

    // Stale expectedVersion (1 instead of 2) with new idempotency key -> 409 VERSION_CONFLICT
    const staleWrite = await request(app)
      .patch(`/api/v1/service/sessions/${sessionAId}/facts`)
      .set('Cookie', [cookieA])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-stale-check')
      .send({
        expectedVersion: 1,
        updates: { state: 'Haryana' },
      });
    expect(staleWrite.status).toBe(409);
    expect(staleWrite.body.error).toBe('VERSION_CONFLICT');
  });

  it('completes end-to-end deterministic workflow -> SELF_REPORTED_READY_FOR_SUBMISSION Case File -> Escalation -> Revocation & Erasure', async () => {
    const app = createApp();
    const createRes = await request(app)
      .post('/api/v1/service/sessions')
      .set('X-Requested-With', 'MandiSaathi')
      .send({ language: 'en' });
    const cookie = (createRes.headers['set-cookie']?.[0] || '').split(';')[0]!;
    const sid = createRes.body.snapshot.sessionPublicId;

    // Missing Idempotency-Key header rejected cleanly
    const missingIdem = await request(app)
      .post(`/api/v1/service/sessions/${sid}/confirm`)
      .set('Cookie', [cookie])
      .set('X-Requested-With', 'MandiSaathi')
      .send({ expectedVersion: 1 });
    expect(missingIdem.status).toBe(400);
    expect(missingIdem.body.error).toBe('IDEMPOTENCY_KEY_REQUIRED');

    // Missing expectedVersion rejected cleanly
    const missingVer = await request(app)
      .post(`/api/v1/service/sessions/${sid}/confirm`)
      .set('Cookie', [cookie])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-missing-ver-1')
      .send({});
    expect(missingVer.status).toBe(400);
    expect(missingVer.body.error).toBe('VERSION_REQUIRED');

    // Premature confirmation rejected before slots completed
    const prematureConfirm = await request(app)
      .post(`/api/v1/service/sessions/${sid}/confirm`)
      .set('Cookie', [cookie])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-premature-confirm-1')
      .send({ expectedVersion: 1 });
    expect(prematureConfirm.status).toBe(400);

    // Fill all required owner slots via deterministic PATCH (works reliably without external LLM)
    const fillRes = await request(app)
      .patch(`/api/v1/service/sessions/${sid}/facts`)
      .set('Cookie', [cookie])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-fill-all-1')
      .send({
        expectedVersion: 1,
        updates: {
          state: 'Punjab',
          district: 'Khanna',
          cropType: 'Wheat',
          cultivatorType: 'OWNER',
          hasAadhaarLinkedMobileReady: true,
          hasLandRecordCopyReady: true,
          hasAadhaarSeededBankAccountReady: true,
        },
      });
    expect(fillRes.status).toBe(200);
    expect(fillRes.body.snapshot.currentStage).toBe('USER_CONFIRMATION');
    expect(fillRes.body.snapshot.readinessSummary.readinessStatus).toBe('SELF_REPORTED_READY_FOR_SUBMISSION');

    // Confirm and generate Case File
    const confirmRes = await request(app)
      .post(`/api/v1/service/sessions/${sid}/confirm`)
      .set('Cookie', [cookie])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-confirm-final-1')
      .send({ expectedVersion: 2 });
    expect(confirmRes.status).toBe(201);
    const caseRef = confirmRes.body.caseFile.caseReference;
    expect(caseRef).toMatch(/^CASE-\d{4}-/);
    expect(confirmRes.body.caseFile.readinessStatus).toBe('SELF_REPORTED_READY_FOR_SUBMISSION');
    expect(confirmRes.body.caseFile.independentlyVerifiedItems).toEqual([]);
    expect(confirmRes.body.caseFile.referralGuidance.externalSubmissionVerified).toBe(false);

    // Printable HTML dossier view
    const htmlRes = await request(app)
      .get(`/api/v1/service/cases/${caseRef}?format=printable`)
      .set('Cookie', [cookie]);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.text).toContain(caseRef);
    expect(htmlRes.text).toContain('My own land');
    expect(htmlRes.text).not.toContain('<td>OWNER</td>');

    // Escalation prepares honest CITIZEN_READY_REFERRAL_SUMMARY
    const escRes = await request(app)
      .post(`/api/v1/service/sessions/${sid}/escalate`)
      .set('Cookie', [cookie])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-escalate-1')
      .send({ reason: 'Need local helpdesk check', expectedVersion: 3 });
    expect(escRes.status).toBe(201);
    expect(escRes.body.referral.referralType).toBe('CITIZEN_READY_REFERRAL_SUMMARY');
    expect(escRes.body.referral.externalSubmissionVerified).toBe(false);

    // Revoke credential -> subsequent read returns 401 SESSION_REVOKED
    const revRes = await request(app)
      .post(`/api/v1/service/sessions/${sid}/revoke`)
      .set('Cookie', [cookie])
      .set('X-Requested-With', 'MandiSaathi')
      .send({});
    expect(revRes.status).toBe(200);

    const postRevoke = await request(app)
      .get(`/api/v1/service/sessions/${sid}`)
      .set('Cookie', [cookie]);
    expect(postRevoke.status).toBe(401);
  });

  it('enforces Cache-Control: no-store on private endpoints, validates malformed JSON cleanly, and rejects forged draftId confirmation', async () => {
    const app = createApp();
    const createRes = await request(app)
      .post('/api/v1/service/sessions')
      .set('X-Requested-With', 'MandiSaathi')
      .send({ language: 'hi' });
    expect(createRes.status).toBe(201);
    expect(createRes.headers['cache-control']).toContain('no-store');
    const cookie = (createRes.headers['set-cookie']?.[0] || '').split(';')[0]!;
    const sid = createRes.body.snapshot.sessionPublicId;

    // Submitting a forged draftId must be rejected cleanly with 400
    const forgedDraftRes = await request(app)
      .post(`/api/v1/service/sessions/${sid}/turns/message`)
      .set('Cookie', [cookie])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-forged-draft-1')
      .send({
        text: 'Mera Punjab mein gehu hai',
        language: 'hi',
        expectedVersion: 1,
        confirmedByUser: true,
        draftId: 'forged-draft-id-999',
      });
    expect(forgedDraftRes.status).toBe(400);
    expect(forgedDraftRes.body.error).toBe('INVALID_VOICE_DRAFT');

    // Sending valid confirmed text works cleanly via deterministic NLU without GEMINI_API_KEY
    const msgRes = await request(app)
      .post(`/api/v1/service/sessions/${sid}/turns/message`)
      .set('Cookie', [cookie])
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-valid-msg-1')
      .send({
        text: 'पंजाब लुधियाना में अपनी ज़मीन पर गेहूँ बेचना है',
        language: 'hi',
        expectedVersion: 1,
        confirmedByUser: true,
      });
    expect(msgRes.status).toBe(200);
    expect(msgRes.headers['cache-control']).toContain('no-store');
    expect(msgRes.body.snapshot.collectedFacts.state?.value).toBe('Punjab');
    expect(msgRes.body.snapshot.collectedFacts.cropType?.value).toBe('Wheat');

    // Malformed JSON payload returns clean 400 JSON without stack trace leak
    const badJson = await request(app)
      .post('/api/v1/service/sessions')
      .set('X-Requested-With', 'MandiSaathi')
      .set('Content-Type', 'application/json')
      .send('{"language": ');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error).toBe('INVALID_JSON');
  });
});
