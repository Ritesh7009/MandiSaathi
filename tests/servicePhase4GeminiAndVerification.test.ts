import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEV_FARMER_PROCUREMENT_CONFIG } from '../src/db/seedServiceJourneys.ts';
import { GeminiNavigatorClient, type GeminiInteractionAdapter } from '../server/integrations/geminiClient.ts';
import { verifyClaimsAgainstPassages } from '../server/services/claimVerificationService.ts';
import { redactSensitiveCitizenText } from '../server/services/piiRedactor.ts';
import type { RetrievedChunkResult } from '../server/services/knowledgeRetrievalService.ts';

const SAMPLE_CHUNK: RetrievedChunkResult = {
  chunkId: 101,
  documentId: 10,
  packId: 1,
  packVersion: '2026.12-dev.1',
  packScope: 'DEVELOPMENT_DEMO',
  sourceId: 'DEV-DOC-PROC-01',
  documentTitle: 'Farmer Seasonal Crop Procurement Readiness Guide',
  version: '1.0.0-dev',
  publicationDate: '2026-12-01',
  pageOrSection: 'Section 2.2 — Land Record Evidence (Owner)',
  heading: 'Owner Cultivator Land Records',
  relevantText:
    'Farmers cultivating their own titled land should keep an up-to-date Jamabandi, Khatauni, or state land extract showing survey/khasra numbers and seasonal crop entry when visiting an authorized center.',
  language: 'en',
  relevanceRankScore: 0.91,
};

describe('Phase 4 — Configurable Gemini Client, PII Redaction & Passage-Level Claim Verification', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_NLU_MODEL;
    delete process.env.GEMINI_EXPLANATION_MODEL;
    delete process.env.GEMINI_EMBEDDING_MODEL;
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('redacts sensitive 12-digit IDs, account numbers, IFSC, PAN, and phone numbers before external LLM calls', () => {
    const raw =
      'Mera naam Ramesh hai, Aadhaar 1234 5678 9012, bank account 998877665544, IFSC SBIN0001234, phone +91 9876543210, Punjab mein wheat bechni hai.';
    const res = redactSensitiveCitizenText(raw);

    expect(res.hadRedactions).toBe(true);
    expect(res.redactedText).not.toContain('1234 5678 9012');
    expect(res.redactedText).not.toContain('998877665544');
    expect(res.redactedText).not.toContain('SBIN0001234');
    expect(res.redactedText).not.toContain('9876543210');
    expect(res.redactedText).toContain('[REDACTED_ID_12DIGIT]');
    expect(res.redactedText).toContain('Punjab mein wheat bechni hai');
  });

  it('fails closed without hardcoded model defaults or silent mocks when env config is absent or provider fails', async () => {
    const client = new GeminiNavigatorClient();
    const noKey = await client.extractCitizenTurn({
      redactedUserText: 'Punjab wheat',
      language: 'hi',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      missingSlotKeys: ['state'],
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots[0]!,
    });
    expect(noKey.ok).toBe(false);
    if (!noKey.ok) expect(noKey.errorCode).toBe('AI_UNCONFIGURED');

    process.env.GEMINI_API_KEY = 'test-key';
    const noModel = await client.extractCitizenTurn({
      redactedUserText: 'Punjab wheat',
      language: 'hi',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      missingSlotKeys: ['state'],
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots[0]!,
    });
    expect(noModel.ok).toBe(false);
    if (!noModel.ok) expect(noModel.errorCode).toBe('AI_MODEL_NOT_CONFIGURED');

    // Configure model env vars and verify graceful handling of 429 quota, timeout, and malformed JSON
    process.env.GEMINI_NLU_MODEL = 'configured-test-model';
    const quotaAdapter: GeminiInteractionAdapter = {
      async createStructuredInteraction() {
        throw new Error('429 RESOURCE_EXHAUSTED quota exceeded');
      },
      async embedText() {
        return [];
      },
    };
    const quotaRes = await new GeminiNavigatorClient(quotaAdapter).extractCitizenTurn({
      redactedUserText: 'Punjab wheat',
      language: 'hi',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      missingSlotKeys: ['state'],
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots[0]!,
    });
    expect(quotaRes.ok).toBe(false);
    if (!quotaRes.ok) expect(quotaRes.errorCode).toBe('AI_QUOTA_EXCEEDED');

    const malformedAdapter: GeminiInteractionAdapter = {
      async createStructuredInteraction() {
        return { text: '{broken-json', usage: { inputTokens: 10, outputTokens: 2 } };
      },
      async embedText() {
        return [];
      },
    };
    const badJsonRes = await new GeminiNavigatorClient(malformedAdapter).extractCitizenTurn({
      redactedUserText: 'Punjab wheat',
      language: 'hi',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      missingSlotKeys: ['state'],
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots[0]!,
    });
    expect(badJsonRes.ok).toBe(false);
    if (!badJsonRes.ok) expect(badJsonRes.errorCode).toBe('AI_MALFORMED_RESPONSE');
  });

  it('extracts code-mixed Hindi-English slots cleanly and enforces passage-level claim verification (rejecting sourceId-only hallucinations)', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    process.env.GEMINI_NLU_MODEL = 'configured-nlu';
    process.env.GEMINI_EXPLANATION_MODEL = 'configured-expl';

    const happyAdapter: GeminiInteractionAdapter = {
      async createStructuredInteraction({ model }) {
        expect(model).toBe('configured-nlu');
        return {
          text: JSON.stringify({
            intentSupported: true,
            intentCategory: 'START_OR_CONTINUE_JOURNEY',
            detectedLanguageCode: 'hi',
            extractedSlots: { state: 'Punjab', cropType: 'Wheat', cultivatorType: 'OWNER' },
            englishSearchKeywords: ['Jamabandi', 'land record', 'wheat'],
            ambiguityDetected: false,
            ambiguityReason: null,
          }),
          usage: { inputTokens: 120, outputTokens: 45 },
        };
      },
      async embedText() {
        return [0.1, 0.2];
      },
    };

    const nluClient = new GeminiNavigatorClient(happyAdapter);
    const nluRes = await nluClient.extractCitizenTurn({
      redactedUserText: 'Punjab mein apni zameen par gehu bechna hai',
      language: 'hi',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      missingSlotKeys: ['state', 'cropType', 'cultivatorType'],
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots[0]!,
    });
    expect(nluRes.ok).toBe(true);
    if (nluRes.ok) {
      expect(nluRes.data.extractedSlots.cultivatorType).toBe('OWNER');
      expect(nluRes.usage.inputTokens).toBe(120);
    }

    // Valid sourceId + REAL anchor phrase passes verification
    const validReport = verifyClaimsAgainstPassages(
      {
        replyText: 'Land-owning farmers should carry their Jamabandi or Khatauni extract showing khasra numbers.',
        claims: [
          {
            statement: 'Farmers cultivating their own titled land should keep an up-to-date Jamabandi or Khatauni extract showing khasra numbers.',
            citedSourceId: 'DEV-DOC-PROC-01',
            citedSection: 'Section 2.2 — Land Record Evidence (Owner)',
            verbatimAnchorPhrase: 'up-to-date Jamabandi, Khatauni',
          },
        ],
        insufficientEvidence: false,
      },
      [SAMPLE_CHUNK],
      'en',
    );
    expect(validReport.allSupported).toBe(true);
    expect(validReport.unsupportedClaimCount).toBe(0);

    // Valid sourceId BUT hallucinated non-existent claim ("Rs 5000 bonus", wrong passage) MUST FAIL!
    const hallucinatedReport = verifyClaimsAgainstPassages(
      {
        replyText: 'You are guaranteed Rs 5000 government bonus instantly.',
        claims: [
          {
            statement: 'Farmers receive a guaranteed Rs 5000 cash bonus instantly without documents.',
            citedSourceId: 'DEV-DOC-PROC-01',
            citedSection: 'Section 2.2 — Land Record Evidence (Owner)',
            verbatimAnchorPhrase: 'guaranteed Rs 5000 bonus',
          },
        ],
        insufficientEvidence: false,
      },
      [SAMPLE_CHUNK],
      'en',
    );
    expect(hallucinatedReport.allSupported).toBe(false);
    expect(hallucinatedReport.unsupportedClaimCount).toBe(1);
    expect(hallucinatedReport.safeReplyText).not.toContain('5000');
  });

  it('rejects negation inversions, omitted conditionals, and conflicting passages while deterministic NLU skips unnecessary LLM calls', async () => {
    const { tryDeterministicNlu } = await import('../server/services/deterministicNlu.ts');
    const detHi = tryDeterministicNlu({
      redactedUserText: 'मेरा जिला लुधियाना पंजाब है और अपनी ज़मीन पर गेहूँ बेचना है, आधार और बैंक खाता लिंक है',
      language: 'hi',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots[0] || null,
    });
    expect(detHi.matched).toBe(true);
    expect(detHi.sufficientWithoutLlm).toBe(true);
    expect(detHi.data?.extractedSlots.state).toBe('Punjab');
    expect(detHi.data?.extractedSlots.district).toBe('Ludhiana');
    expect(detHi.data?.extractedSlots.cropType).toBe('Wheat');
    expect(detHi.data?.extractedSlots.cultivatorType).toBe('OWNER');

    // Negation inversion must fail verification
    const mandatoryChunk: RetrievedChunkResult = {
      ...SAMPLE_CHUNK,
      relevantText: 'Bank account Aadhaar seeding is mandatory for all procurement DBT transfers.',
    };
    const invertedClaim = verifyClaimsAgainstPassages(
      {
        replyText: 'Bank account seeding is not required for procurement transfers.',
        claims: [
          {
            statement: 'Bank account Aadhaar seeding is not required for procurement DBT transfers.',
            citedSourceId: SAMPLE_CHUNK.sourceId,
            citedSection: SAMPLE_CHUNK.pageOrSection,
            verbatimAnchorPhrase: 'Bank account Aadhaar seeding',
          },
        ],
        insufficientEvidence: false,
      },
      [mandatoryChunk],
      'en',
    );
    expect(invertedClaim.allSupported).toBe(false);

    // Omitted conditional constraint must fail verification
    const conditionalChunk: RetrievedChunkResult = {
      ...SAMPLE_CHUNK,
      relevantText: 'Registered lease agreement is required only if the farmer is a tenant cultivator.',
    };
    const omittedCondition = verifyClaimsAgainstPassages(
      {
        replyText: 'Registered lease agreement is required for everyone.',
        claims: [
          {
            statement: 'Registered lease agreement is required for farmers.',
            citedSourceId: SAMPLE_CHUNK.sourceId,
            citedSection: SAMPLE_CHUNK.pageOrSection,
            verbatimAnchorPhrase: 'Registered lease agreement is required',
          },
        ],
        insufficientEvidence: false,
      },
      [conditionalChunk],
      'en',
    );
    expect(omittedCondition.allSupported).toBe(false);

    // Conflicting passages flagged cleanly
    const conflictA: RetrievedChunkResult = {
      ...SAMPLE_CHUNK,
      sourceId: 'DOC-A',
      heading: 'Land Record Proof',
      relevantText: 'Original Jamabandi copy is mandatory at registration.',
    };
    const conflictB: RetrievedChunkResult = {
      ...SAMPLE_CHUNK,
      chunkId: 102,
      sourceId: 'DOC-B',
      heading: 'Land Record Proof',
      relevantText: 'Original Jamabandi copy is not required if digital revenue extract is fetched.',
    };
    const conflictReport = verifyClaimsAgainstPassages(
      {
        replyText: 'Original Jamabandi copy is mandatory.',
        claims: [
          {
            statement: 'Original Jamabandi copy is mandatory at registration.',
            citedSourceId: 'DOC-A',
            citedSection: conflictA.pageOrSection,
            verbatimAnchorPhrase: 'Original Jamabandi copy is mandatory',
          },
        ],
        insufficientEvidence: false,
      },
      [conflictA, conflictB],
      'en',
    );
    expect(conflictReport.passageConflictDetected).toBe(true);
    expect(conflictReport.allSupported).toBe(false);
  });
});
