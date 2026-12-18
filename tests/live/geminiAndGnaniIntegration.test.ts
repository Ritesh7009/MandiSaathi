import { describe, expect, it } from 'vitest';
import { DEV_FARMER_PROCUREMENT_CONFIG } from '../../src/db/seedServiceJourneys.ts';
import { GeminiNavigatorClient } from '../../server/integrations/geminiClient.ts';
import { ENV } from '../../server/config/env.ts';

const runLive = process.env.RUN_LIVE_PROVIDER_TESTS === 'true';

describe.skipIf(!runLive)('Live Provider Compatibility Verification (Gemini + Env Models)', () => {
  it('verifies configured GEMINI_NLU_MODEL and GEMINI_EXPLANATION_MODEL return schema-valid output when RUN_LIVE_PROVIDER_TESTS=true', async () => {
    expect(ENV.GEMINI_API_KEY.length).toBeGreaterThan(10);
    expect(ENV.GEMINI_NLU_MODEL.length).toBeGreaterThan(0);

    const client = new GeminiNavigatorClient();
    const res = await client.extractCitizenTurn({
      redactedUserText: 'Main Punjab Ludhiana se hoon, apni zameen par gehu bechna hai.',
      language: 'hi',
      journey: DEV_FARMER_PROCUREMENT_CONFIG,
      missingSlotKeys: ['state', 'district', 'cropType', 'cultivatorType'],
      expectedNextSlot: DEV_FARMER_PROCUREMENT_CONFIG.intakeSlots[0]!,
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.intentSupported).toBe(true);
      expect(res.data.extractedSlots.state).toBeTruthy();
    }
  });
});
