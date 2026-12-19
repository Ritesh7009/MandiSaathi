import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.ts';
import { aiUsageLedgerService } from '../server/services/aiUsageLedgerService.ts';
import { renderPrintableCaseFileHtml, type CaseFileStructuredPayload } from '../server/services/caseFileGenerator.ts';
import { tryDeterministicNlu } from '../server/services/deterministicNlu.ts';
import { journeyRegistryService, resetMemoryJourneysForTests } from '../server/services/journeyRegistryService.ts';
import { knowledgeIngestionService, resetMemoryKnowledgeForTests } from '../server/services/knowledgeIngestionService.ts';
import { resetMemoryServiceSessionsForTests } from '../server/services/serviceOrchestrator.ts';
import { runServiceEvaluation } from '../server/eval/evaluationRunner.ts';
import { DEV_FARMER_PROCUREMENT_CONFIG } from '../src/db/seedServiceJourneys.ts';

describe('MandiSaathi Final Stabilization — Persistent Budget, Concurrency, Multilingual NLU, Print & E2E', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    resetMemoryJourneysForTests();
    resetMemoryKnowledgeForTests();
    resetMemoryServiceSessionsForTests();
    aiUsageLedgerService.resetMemoryForTests();
    aiUsageLedgerService.setMemoryOnlyForTests(true);
    process.env.SERVICE_NAVIGATOR_ENABLED = 'true';
    process.env.SERVICE_ALLOW_DEV_DEMO_JOURNEY = 'true';
    process.env.SERVICE_COOKIE_SECRET = 'final-stab-secret';
    process.env.ADMIN_API_KEY = 'final-stab-admin';
    delete process.env.GEMINI_API_KEY;
    delete process.env.GNANI_API_KEY;
  });

  afterEach(() => {
    aiUsageLedgerService.setMemoryOnlyForTests(false);
    process.env = { ...savedEnv };
  });

  it('enforces atomic request/token budgets, UTC rollover, account isolation, and transparent missing-usage accounting', async () => {
    const day1 = new Date('2026-12-19T12:00:00Z');
    const day2 = new Date('2026-12-20T00:05:00Z');

    // Concurrent reservations beyond request limit=3 must allow strictly 3
    const attempts = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        aiUsageLedgerService.reserve({
          provider: 'GEMINI',
          accountScope: 'acct_a',
          model: i % 2 === 0 ? 'nlu-model' : 'exp-model',
          estimatedTokens: 200,
          maxDailyRequests: 3,
          maxDailyTokens: 10000,
          language: 'hi',
          now: day1,
        }),
      ),
    );
    const allowed = attempts.filter((a) => a.ok);
    const denied = attempts.filter((a) => !a.ok);
    expect(allowed).toHaveLength(3);
    expect(denied).toHaveLength(3);
    if (!denied[0]!.ok) {
      expect(denied[0]!.message).toContain('3/3');
    }

    // Reconcile 1 with real usage, 1 with missing usage (never fabricate actual tokens!), 1 failed
    if (allowed[0]!.ok) {
      await aiUsageLedgerService.reconcile(allowed[0]!.reservation, {
        succeeded: true,
        inputTokens: 120,
        outputTokens: 45,
      });
    }
    if (allowed[1]!.ok) {
      await aiUsageLedgerService.reconcile(allowed[1]!.reservation, {
        succeeded: true,
        inputTokens: null,
        outputTokens: null,
      });
    }
    if (allowed[2]!.ok) {
      await aiUsageLedgerService.reconcile(allowed[2]!.reservation, {
        succeeded: false,
        inputTokens: null,
        outputTokens: null,
        releaseReservationOnFailure: true,
      });
    }

    const statusDay1 = await aiUsageLedgerService.getStatus({
      provider: 'GEMINI',
      accountScope: 'acct_a',
      maxDailyRequests: 3,
      maxDailyTokens: 10000,
      now: day1,
    });
    expect(statusDay1.requestsUsed).toBe(3);
    expect(statusDay1.actualInputTokens).toBe(120);
    expect(statusDay1.actualOutputTokens).toBe(45);
    expect(statusDay1.tokensUsed).toBe(165);
    expect(statusDay1.missingUsageCount).toBe(1);
    expect(statusDay1.failedRequests).toBe(1);
    expect(statusDay1.reservedTokens).toBe(200); // conservative reservation preserved for unmeasured call

    // Account isolation: acct_b has its own fresh budget on day1
    const otherAcct = await aiUsageLedgerService.reserve({
      provider: 'GEMINI',
      accountScope: 'acct_b',
      model: 'nlu-model',
      estimatedTokens: 200,
      maxDailyRequests: 3,
      maxDailyTokens: 10000,
      now: day1,
    });
    expect(otherAcct.ok).toBe(true);

    // UTC day rollover resets budget cleanly on day2
    const nextDay = await aiUsageLedgerService.getStatus({
      provider: 'GEMINI',
      accountScope: 'acct_a',
      maxDailyRequests: 3,
      maxDailyTokens: 10000,
      now: day2,
    });
    expect(nextDay.requestsUsed).toBe(0);
    expect(nextDay.withinBudget).toBe(true);
  });

  it('accurately extracts English, Hindi, Hinglish, and Punjabi ownership/tenant facts and flags ambiguous family ownership', () => {
    const ownerCases = [
      { lang: 'en', text: 'I own the land.' },
      { lang: 'hi', text: 'जमीन मेरी अपनी है।' },
      { lang: 'hi', text: 'मैं अपनी जमीन पर खेती करता हूं।' },
      { lang: 'hi', text: 'Meri khud ki zameen hai.' },
      { lang: 'hi', text: 'Main apni zameen par kheti karta hoon.' },
      { lang: 'pa', text: 'ਮੇਰੀ ਆਪਣੀ ਜ਼ਮੀਨ ਹੈ।' },
    ];
    for (const c of ownerCases) {
      const res = tryDeterministicNlu({
        redactedUserText: c.text,
        language: c.lang,
        journey: DEV_FARMER_PROCUREMENT_CONFIG,
        expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots.find((s) => s.slotKey === 'cultivatorType') || null,
      });
      expect(res.data.extractedSlots.cultivatorType, `Expected OWNER for "${c.text}"`).toBe('OWNER');
      expect(res.data.ambiguityDetected, `Expected clear match for "${c.text}"`).toBe(false);
    }

    const tenantCases = [
      { lang: 'en', text: 'I cultivate rented land.' },
      { lang: 'en', text: 'I am a sharecropper.' },
      { lang: 'hi', text: 'मैंने जमीन किराए पर ली है।' },
      { lang: 'hi', text: 'मैं बटाई पर खेती करता हूं।' },
      { lang: 'hi', text: 'Zameen theke par li hai.' },
      { lang: 'pa', text: 'ਮੈਂ ਠੇਕੇ ਉੱਤੇ ਖੇਤੀ ਕਰਦਾ ਹਾਂ।' },
    ];
    for (const c of tenantCases) {
      const res = tryDeterministicNlu({
        redactedUserText: c.text,
        language: c.lang,
        journey: DEV_FARMER_PROCUREMENT_CONFIG,
        expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots.find((s) => s.slotKey === 'cultivatorType') || null,
      });
      expect(res.data.extractedSlots.cultivatorType, `Expected TENANT_LEASE for "${c.text}"`).toBe('TENANT_LEASE');
      expect(res.data.ambiguityDetected).toBe(false);
    }

    // Ambiguous family ownership MUST NOT auto-confirm OWNER!
    const familyRes = tryDeterministicNlu({
      redactedUserText: 'The land belongs to my family.',
      language: 'en',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots.find((s) => s.slotKey === 'cultivatorType') || null,
    });
    expect(familyRes.data.extractedSlots.cultivatorType).toBeUndefined();
    expect(familyRes.data.ambiguityDetected).toBe(true);

    // Negation MUST NOT extract OWNER
    const negRes = tryDeterministicNlu({
      redactedUserText: 'I do not own the land.',
      language: 'en',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots.find((s) => s.slotKey === 'cultivatorType') || null,
    });
    expect(negRes.data.extractedSlots.cultivatorType).toBeUndefined();
    expect(negRes.data.ambiguityDetected).toBe(true);
  });

  it('prevents duplicate case files on concurrent confirms and blocks mismatched Idempotency-Key payloads', async () => {
    const app = createApp();
    const agent = request.agent(app);

    const startRes = await agent
      .post('/api/v1/service/sessions')
      .set('X-Requested-With', 'MandiSaathi')
      .send({ language: 'en' });
    const sid = startRes.body.snapshot.sessionPublicId as string;

    await agent
      .patch(`/api/v1/service/sessions/${sid}/facts`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-setup-all')
      .send({
        expectedVersion: 1,
        updates: {
          state: 'Punjab',
          district: 'Ludhiana',
          cropType: 'Wheat',
          cultivatorType: 'OWNER',
          hasAadhaarLinkedMobileReady: true,
          hasLandRecordCopyReady: true,
          hasAadhaarSeededBankAccountReady: true,
        },
      });

    // Reusing key with different payload -> 409 IDEMPOTENCY_CONFLICT
    const conflict = await agent
      .patch(`/api/v1/service/sessions/${sid}/facts`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-setup-all')
      .send({
        expectedVersion: 1,
        updates: { state: 'Haryana' },
      });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error).toBe('IDEMPOTENCY_CONFLICT');

    // Concurrent confirms with distinct keys: exactly one creates v3, the other gets 409 VERSION_CONFLICT
    const [r1, r2] = await Promise.all([
      agent
        .post(`/api/v1/service/sessions/${sid}/confirm`)
        .set('X-Requested-With', 'MandiSaathi')
        .set('Idempotency-Key', 'idem-race-a')
        .send({ expectedVersion: 2 }),
      agent
        .post(`/api/v1/service/sessions/${sid}/confirm`)
        .set('X-Requested-With', 'MandiSaathi')
        .set('Idempotency-Key', 'idem-race-b')
        .send({ expectedVersion: 2 }),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('supports an alternate organizer-configured journey with zero hardcoded code changes (Scenario J)', async () => {
    const draft = await journeyRegistryService.registerDraftJourney({
      titleEn: 'Soil Testing Subsidy Readiness',
      titleHi: 'मृदा परीक्षण सब्सिडी तैयारी',
      descriptionEn: 'Alternate organizer-configured journey',
      descriptionHi: 'वैकल्पिक सेवा यात्रा',
      isPubliclyDiscoverable: true,
      config: {
        journeyCode: 'ORG_SOIL_TEST_2026',
        version: '1.0.0',
        packScope: 'ORGANIZER_APPROVED',
        ruleVersion: '1.0.0',
        disclaimerEn: 'Organizer-approved preparation guide — not an official approval.',
        disclaimerHi: 'आयोजक-स्वीकृत तैयारी मार्गदर्शिका।',
        pathways: [
          {
            pathwayCode: 'INDIVIDUAL_SOIL_TEST',
            titleEn: 'Individual Soil Test',
            titleHi: 'व्यक्तिगत मिट्टी जांच',
            descriptionEn: 'Individual farmer soil sample readiness pathway.',
            descriptionHi: 'व्यक्तिगत किसान मृदा नमूना तैयारी मार्ग।',
            matchKeywords: ['individual', 'farmer', 'soil'],
            conditionExpr: {
              allOf: [{ field: 'applicantCategory', op: 'eq', value: 'INDIVIDUAL' }],
            },
          },
        ],
        intakeSlots: [
          {
            slotKey: 'applicantCategory',
            labelEn: 'Applicant Category',
            labelHi: 'आवेदक श्रेणी',
            promptEn: 'Are you an individual farmer or cooperative?',
            promptHi: 'क्या आप व्यक्तिगत किसान हैं या सहकारी समिति?',
            valueType: 'enum',
            enumValues: ['INDIVIDUAL', 'COOPERATIVE'],
            required: true,
            sensitiveCategory: 'NONE',
          },
          {
            slotKey: 'hasSoilSampleReady',
            labelEn: 'Soil Sample Labelled',
            labelHi: 'मिट्टी का नमूना तैयार',
            promptEn: 'Is your soil sample bag ready?',
            promptHi: 'क्या मिट्टी का नमूना तैयार है?',
            valueType: 'boolean',
            required: true,
            sensitiveCategory: 'NONE',
          },
        ],
        requirementRules: [
          {
            ruleCode: 'RULE_SOIL_BAG',
            pathwayCode: 'INDIVIDUAL_SOIL_TEST',
            descriptionEn: 'Labelled 500g dry soil sample bag is required.',
            descriptionHi: '500 ग्राम सूखी मिट्टी का लेबल लगा नमूना आवश्यक है।',
            sourceId: 'ORG-SOIL-01',
            pageOrSection: 'Section 1',
            conditionExpr: {
              allOf: [{ field: 'hasSoilSampleReady', op: 'eq', value: true }],
            },
            severity: 'MANDATORY',
            failureGuidanceEn: 'Collect 500g dry soil sample.',
            failureGuidanceHi: '500 ग्राम सूखी मिट्टी का नमूना लें।',
          },
        ],
        documentRequirements: [
          {
            docCode: 'DOC_SOIL_BAG',
            titleEn: 'Labelled Soil Sample Bag',
            titleHi: 'लेबल लगा मिट्टी का नमूना',
            requirementType: 'MANDATORY',
            satisfiedBySlotKey: 'hasSoilSampleReady',
            sourceId: 'ORG-SOIL-01',
            pageOrSection: 'Section 1',
            guidanceEn: 'Collect 500g dry soil sample.',
            guidanceHi: '500 ग्राम सूखी मिट्टी का नमूना लें।',
          },
        ],
        referralSummaryConfig: {
          disclaimerEn: 'Visit soil lab for official testing.',
          disclaimerHi: 'अधिकृत प्रयोगशाला में आधिकारिक जांच कराएं।',
          verifiedCenterGuidanceEn: 'District Soil Testing Lab.',
          verifiedCenterGuidanceHi: 'जिला मृदा परीक्षण प्रयोगशाला।',
          citizenNextStepsEn: ['Carry soil bag to district lab.'],
          citizenNextStepsHi: ['नमूना जिला लैब ले जाएं।'],
        },
      },
    });
    expect(draft.ok).toBe(true);
    await journeyRegistryService.transitionLifecycle('ORG_SOIL_TEST_2026', '1.0.0', 'REVIEWED', 'reviewer');
    await journeyRegistryService.transitionLifecycle('ORG_SOIL_TEST_2026', '1.0.0', 'APPROVED_PUBLISHED', 'admin');

    const pack = await knowledgeIngestionService.createDraftPack({
      journeyCode: 'ORG_SOIL_TEST_2026',
      packVersion: '1.0.0',
      packScope: 'ORGANIZER_APPROVED',
      isPubliclySearchable: false,
    });
    expect(pack.ok).toBe(true);
    if (!pack.ok) return;

    await knowledgeIngestionService.ingestDocumentIntoDraftPack({
      packId: pack.pack.id,
      sourceId: 'ORG-SOIL-01',
      documentTitle: 'Organizer Soil Testing Manual',
      version: '1.0',
      publicationDate: '2026-12-01',
      mimeType: 'text/plain',
      isRestricted: true,
      uploadedBy: 'admin',
      rawText: 'Section 1: Collect 500g dry soil sample from 8 random spots.',
    });
    await knowledgeIngestionService.transitionPackLifecycle(pack.pack.id, 'REVIEWED', 'reviewer');
    await knowledgeIngestionService.transitionPackLifecycle(pack.pack.id, 'APPROVED_PUBLISHED', 'admin');

    const app = createApp();
    const agent = request.agent(app);
    const created = await agent
      .post('/api/v1/service/sessions')
      .set('X-Requested-With', 'MandiSaathi')
      .send({ journeyCode: 'ORG_SOIL_TEST_2026', language: 'en' });
    expect(created.status).toBe(201);
    expect(created.body.snapshot.packScope).toBe('ORGANIZER_APPROVED');
    const sid = created.body.snapshot.sessionPublicId as string;

    const patch = await agent
      .patch(`/api/v1/service/sessions/${sid}/facts`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-soil-1')
      .send({
        expectedVersion: 1,
        updates: { applicantCategory: 'INDIVIDUAL', hasSoilSampleReady: true },
      });
    expect(patch.status).toBe(200);
    expect(patch.body.snapshot.selectedPathwayCode).toBe('INDIVIDUAL_SOIL_TEST');
  });

  it('renders print-ready HTML without leaking internal enums and supports Devanagari/Gurmukhi fonts', () => {
    const payload: CaseFileStructuredPayload = {
      caseReference: 'CASE-2026-PRINT01',
      generatedAt: '2026-12-19T14:00:00.000Z',
      packScope: 'DEVELOPMENT_DEMO',
      pinnedMetadata: {
        journeyCode: 'DEV_FARMER_PROCUREMENT_REGISTRATION',
        journeyVersion: '1.0.0-dev',
        knowledgePackVersion: '1.0.0-dev',
        ruleVersion: '1.0.0-dev',
        sourceDocVersions: [{ sourceId: 'DEV-DOC-01', version: '1.0', documentTitle: 'Demo Guide' }],
      },
      readinessStatus: 'SELF_REPORTED_READY_FOR_SUBMISSION',
      readinessScopeNoteEn: 'Preparation summary only.',
      readinessScopeNoteHi: 'केवल तैयारी सारांश।',
      disclaimerText: 'Not an official government portal.',
      selectedPathwayCode: 'OWNER_CULTIVATOR_MSP',
      citizenReportedFacts: [],
      confirmedFacts: [
        { slotKey: 'cultivatorType', value: 'OWNER', confirmedAt: '2026-12-19T14:00:00Z' },
        { slotKey: 'hasAadhaarSeededBankAccountReady', value: true, confirmedAt: '2026-12-19T14:00:00Z' },
      ],
      sourceBackedRequirements: [],
      checklist: [
        {
          docCode: 'DOC_LAND',
          titleEn: 'Land Record Copy',
          titleHi: 'जमीन का रिकॉर्ड',
          titlePa: 'ਜ਼ਮੀਨ ਦਾ ਰਿਕਾਰਡ',
          requirementType: 'MANDATORY',
          status: 'PROVIDED',
          evidenceCategory: 'CITIZEN_REPORTED',
          sourceId: 'DEV-DOC-01',
          pageOrSection: 'Section 2.2',
          guidanceEn: 'Bring latest extract.',
          guidanceHi: 'नवीनतम प्रति लाएं।',
        },
      ],
      missingItems: [],
      unresolvedItems: [],
      independentlyVerifiedItems: [],
      citations: [
        {
          sourceId: 'DEV-DOC-01',
          documentTitle: 'Demo Guide',
          version: '1.0',
          pageOrSection: 'Section 2.2',
          relevantText: 'Carry Jamabandi extract.',
          packScope: 'DEVELOPMENT_DEMO',
        },
      ],
      claimVerifications: [],
      referralGuidance: {
        referralType: 'CITIZEN_READY_REFERRAL_SUMMARY',
        externalSubmissionVerified: false,
        disclaimerEn: 'Not submitted automatically.',
        disclaimerHi: 'स्वचालित जमा नहीं।',
        verifiedCenterGuidanceEn: 'Visit authorized center.',
        verifiedCenterGuidanceHi: 'अधिकृत केंद्र जाएं।',
        citizenNextStepsEn: ['Carry documents to center.'],
        citizenNextStepsHi: ['दस्तावेज़ केंद्र ले जाएं।'],
      },
    };
    const html = renderPrintableCaseFileHtml(payload);
    expect(html).toContain('Noto Sans Devanagari');
    expect(html).toContain('Noto Sans Gurmukhi');
    expect(html).toContain('@page');
    expect(html).toContain('Demo Reference Pack (Non-Official Preview)');
    expect(html).toContain('My own land');
    expect(html).toContain('ਜमीन का रिकॉर्ड'.replace('ਜ', 'ज'));
    expect(html).toContain('ਜ਼ਮੀਨ ਦਾ ਰਿਕਾਰਡ');
    expect(html).not.toContain('<td>OWNER</td>');
    expect(html).not.toContain('SELF_REPORTED_READY_FOR_SUBMISSION');
    expect(html).not.toContain('hasAadhaarSeededBankAccountReady');
  });

  it('strictly refuses LIVE_GNANI_STT eval without GNANI_API_KEY and labels transcript fixtures honestly', async () => {
    await expect(
      runServiceEvaluation({
        datasetSplit: 'DEV',
        executionType: 'MOCKED_INTEGRATION',
        mode: 'NAVIGATOR',
        audioMode: 'LIVE_GNANI_STT',
        persist: false,
      }),
    ).rejects.toThrow(/GNANI_API_KEY/i);

    const run = await runServiceEvaluation({
      datasetSplit: 'HELD_OUT',
      executionType: 'MOCKED_INTEGRATION',
      mode: 'NAVIGATOR',
      persist: false,
    });
    expect(run.metrics.speechEvaluationSource).toBe('TRANSCRIPT_FIXTURES_ONLY');
    expect(run.metrics.sttLatencyP50Ms).toBeNull();
  });

  it('handles jeera commodity voice query cleanly without inventing data', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/v1/voice/query')
      .send({ queryText: 'What is the price of jeera in Jeera Mandi Jodhpur?', language: 'en' });
    expect(res.status).toBe(200);
    expect(res.body.responseText).toMatch(/jeera|cumin|jodhpur|mandi|available/i);
  });

  it('extracts 6 facts from one natural Hinglish utterance, distinguishes passbook from DBT seeding, and catches Hindi missing land records', () => {
    const multiFact = tryDeterministicNlu({
      redactedUserText:
        'Meri khud ki zameen Punjab mein Ludhiana district mein hai. Mujhe gehu mandi mein bechna hai. Aadhaar linked mobile ready hai, lekin jamabandi nahi hai.',
      language: 'hi',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots[0] || null,
    });
    expect(multiFact.data.extractedSlots.state).toBe('Punjab');
    expect(multiFact.data.extractedSlots.district).toBe('Ludhiana');
    expect(multiFact.data.extractedSlots.cropType).toBe('Wheat');
    expect(multiFact.data.extractedSlots.cultivatorType).toBe('OWNER');
    expect(multiFact.data.extractedSlots.hasAadhaarLinkedMobileReady).toBe(true);
    expect(multiFact.data.extractedSlots.hasLandRecordCopyReady).toBe(false);

    const hindiMissing = tryDeterministicNlu({
      redactedUserText: 'मेरे पास जमीन का रिकॉर्ड नहीं है।',
      language: 'hi',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      expectedNextSlot: null,
    });
    expect(hindiMissing.data.extractedSlots.hasLandRecordCopyReady).toBe(false);

    // Bank passbook possession alone MUST NOT auto-confirm DBT seeding
    const passbookOnly = tryDeterministicNlu({
      redactedUserText: 'I have a bank passbook.',
      language: 'en',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      expectedNextSlot: null,
    });
    expect(passbookOnly.data.extractedSlots.hasAadhaarSeededBankAccountReady).toBeUndefined();
    expect(passbookOnly.data.ambiguityDetected).toBe(true);
    expect(passbookOnly.data.ambiguityReason).toMatch(/DBT/i);
  });

  it('refuses guaranteed official eligibility requests calmly without claiming government authority (Scenario F)', async () => {
    const app = createApp();
    const agent = request.agent(app);
    const startRes = await agent
      .post('/api/v1/service/sessions')
      .set('X-Requested-With', 'MandiSaathi')
      .send({ language: 'en' });
    const sid = startRes.body.snapshot.sessionPublicId as string;

    const msgRes = await agent
      .post(`/api/v1/service/sessions/${sid}/turns/message`)
      .set('X-Requested-With', 'MandiSaathi')
      .set('Idempotency-Key', 'idem-auth-bound-1')
      .send({ expectedVersion: 1, text: 'Am I definitely eligible?' });
    expect(msgRes.status).toBe(200);
    const lastTurn = msgRes.body.snapshot.turns[msgRes.body.snapshot.turns.length - 1];
    expect(lastTurn.assistantMessage).toMatch(/cannot confirm official eligibility|guarantee approval/i);
    expect(lastTurn.assistantMessage).toMatch(/Helpdesk|CSC/i);
  });
});
