import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { auditMigrationsDirectory } from '../scripts/check-migrations.mjs';
import {
  DEV_FARMER_PROCUREMENT_CONFIG,
  DEV_JOURNEY_CODE,
} from '../src/db/seedServiceJourneys.ts';
import {
  JourneyRegistryService,
  canTransitionLifecycle,
  resetMemoryJourneysForTests,
  validateJourneyConfig,
} from '../server/services/journeyRegistryService.ts';
import { ENV } from '../server/config/env.ts';

describe('Phase 1 — Safe SQL Migrations, Env Model Config & Versioned Journey Registry', () => {
  beforeEach(() => {
    resetMemoryJourneysForTests();
    delete process.env.SERVICE_ALLOW_DEV_DEMO_JOURNEY;
    delete process.env.GEMINI_NLU_MODEL;
    delete process.env.GEMINI_EXPLANATION_MODEL;
    delete process.env.GEMINI_EMBEDDING_MODEL;
  });

  it('keeps versioned Drizzle SQL migrations free of unapproved destructive DDL', () => {
    const audit = auditMigrationsDirectory(path.resolve(process.cwd(), 'drizzle'));
    expect(audit.sqlFiles.length).toBeGreaterThanOrEqual(1);
    expect(audit.findings).toEqual([]);

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-mig-audit-'));
    fs.writeFileSync(path.join(tempDir, '0001_bad.sql'), 'DROP TABLE price_records;');
    const badAudit = auditMigrationsDirectory(tempDir);
    expect(badAudit.findings).toEqual([{ file: '0001_bad.sql', pattern: 'DROP TABLE' }]);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('reads Gemini model identifiers strictly from env vars without hardcoded fallbacks', () => {
    expect(ENV.GEMINI_NLU_MODEL).toBe('');
    expect(ENV.GEMINI_EXPLANATION_MODEL).toBe('');
    expect(ENV.GEMINI_EMBEDDING_MODEL).toBe('');

    process.env.GEMINI_NLU_MODEL = 'gemini-custom-nlu-test';
    process.env.GEMINI_EXPLANATION_MODEL = 'gemini-custom-expl-test';
    process.env.GEMINI_EMBEDDING_MODEL = 'gemini-custom-embed-test';

    expect(ENV.GEMINI_NLU_MODEL).toBe('gemini-custom-nlu-test');
    expect(ENV.GEMINI_EXPLANATION_MODEL).toBe('gemini-custom-expl-test');
    expect(ENV.GEMINI_EMBEDDING_MODEL).toBe('gemini-custom-embed-test');
  });

  it('isolates development-only demonstration journeys behind SERVICE_ALLOW_DEV_DEMO_JOURNEY', async () => {
    const registry = new JourneyRegistryService();

    // Disabled by default -> development demo journey is NOT exposed
    const hiddenList = await registry.listAvailableJourneys();
    expect(hiddenList).toHaveLength(0);

    // Explicitly enabled -> development demo journey appears with non-official scope
    process.env.SERVICE_ALLOW_DEV_DEMO_JOURNEY = 'true';
    const visibleList = await registry.listAvailableJourneys();
    expect(visibleList).toHaveLength(1);
    expect(visibleList[0]!.journeyCode).toBe(DEV_JOURNEY_CODE);
    expect(visibleList[0]!.packScope).toBe('DEVELOPMENT_DEMO');
    expect(visibleList[0]!.configJson.disclaimerEn).toContain('DEVELOPMENT DEMONSTRATION JOURNEY ONLY');
  });

  it('enforces strict Zod config validation and controlled DRAFT -> REVIEWED -> APPROVED_PUBLISHED lifecycle', async () => {
    const badConfig = validateJourneyConfig({ journeyCode: 'X' });
    expect(badConfig.ok).toBe(false);
    expect(badConfig.errors?.length).toBeGreaterThan(0);

    const valid = validateJourneyConfig(DEV_FARMER_PROCUREMENT_CONFIG);
    expect(valid.ok).toBe(true);

    const registry = new JourneyRegistryService();
    const orgConfig = {
      ...DEV_FARMER_PROCUREMENT_CONFIG,
      journeyCode: 'ORGANIZER_TEST_PACK',
      version: '2.0.0',
      packScope: 'ORGANIZER_APPROVED' as const,
    };

    const created = await registry.registerDraftJourney({
      config: orgConfig,
      titleEn: 'Official Organizer Service Pack',
      titleHi: 'आधिकारिक आयोजक सेवा पैक',
      descriptionEn: orgConfig.disclaimerEn,
      descriptionHi: orgConfig.disclaimerHi,
    });
    expect(created.ok).toBe(true);

    // Draft is NOT published yet, so default citizen list excludes it
    expect(await registry.listAvailableJourneys()).toHaveLength(0);

    // Duplicate immutable version cannot be silently overwritten
    const dup = await registry.registerDraftJourney({
      config: orgConfig,
      titleEn: 'Overwrite Attempt',
      titleHi: 'अधिलेखन प्रयास',
      descriptionEn: orgConfig.disclaimerEn,
      descriptionHi: orgConfig.disclaimerHi,
    });
    expect(dup.ok).toBe(false);

    // Cannot jump directly DRAFT -> APPROVED_PUBLISHED without REVIEWED step
    expect(canTransitionLifecycle('DRAFT', 'APPROVED_PUBLISHED')).toBe(false);
    const directSkip = await registry.transitionLifecycle('ORGANIZER_TEST_PACK', '2.0.0', 'APPROVED_PUBLISHED', 'admin');
    expect(directSkip.ok).toBe(false);

    const reviewed = await registry.transitionLifecycle('ORGANIZER_TEST_PACK', '2.0.0', 'REVIEWED', 'reviewer');
    expect(reviewed.ok).toBe(true);

    const published = await registry.transitionLifecycle('ORGANIZER_TEST_PACK', '2.0.0', 'APPROVED_PUBLISHED', 'admin');
    expect(published.ok).toBe(true);

    const publicJourneys = await registry.listAvailableJourneys();
    expect(publicJourneys.map((j) => j.journeyCode)).toEqual(['ORGANIZER_TEST_PACK']);
  });
});
