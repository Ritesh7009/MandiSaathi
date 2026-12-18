import { beforeEach, describe, expect, it } from 'vitest';
import {
  KnowledgeIngestionService,
  resetMemoryKnowledgeForTests,
} from '../server/services/knowledgeIngestionService.ts';
import { KnowledgeRetrievalService } from '../server/services/knowledgeRetrievalService.ts';
import { DEV_JOURNEY_CODE } from '../src/db/seedServiceJourneys.ts';

describe('Phase 2 — Immutable Versioned Knowledge Packs & Scope-Isolated Retrieval', () => {
  beforeEach(() => {
    resetMemoryKnowledgeForTests();
    delete process.env.SERVICE_ALLOW_DEV_DEMO_JOURNEY;
  });

  it('prevents mid-session mutation by keeping published packs immutable and enforcing pinned-session isolation', async () => {
    const ingestion = new KnowledgeIngestionService();
    const retrieval = new KnowledgeRetrievalService();

    // Create v1 Organizer pack (restricted, non-publicly searchable)
    const p1Res = await ingestion.createDraftPack({
      journeyCode: 'ORG_SERVICE_1',
      packVersion: '1.0.0',
      packScope: 'ORGANIZER_APPROVED',
      isPubliclySearchable: false,
    });
    expect(p1Res.ok).toBe(true);
    if (!p1Res.ok) return;

    const doc1Res = await ingestion.ingestDocumentIntoDraftPack({
      packId: p1Res.pack.id,
      sourceId: 'ORG-DOC-01',
      documentTitle: 'Official Fertilizer Subsidy Circular',
      version: '2026.1',
      publicationDate: '2026-11-01',
      mimeType: 'text/plain',
      isRestricted: true,
      uploadedBy: 'admin@ey.test',
      rawText: 'Section 1: Land-owning cultivators must carry Jamabandi extract and Aadhaar-linked mobile OTP.',
    });
    expect(doc1Res.ok).toBe(true);

    // Cannot publish without REVIEWED step
    const badPub = await ingestion.transitionPackLifecycle(p1Res.pack.id, 'APPROVED_PUBLISHED', 'admin');
    expect(badPub.ok).toBe(false);

    await ingestion.transitionPackLifecycle(p1Res.pack.id, 'REVIEWED', 'reviewer');
    const pub1 = await ingestion.transitionPackLifecycle(p1Res.pack.id, 'APPROVED_PUBLISHED', 'admin');
    expect(pub1.ok).toBe(true);

    // Immutable once published: adding a document to v1 pack fails cleanly
    const mutatePublished = await ingestion.ingestDocumentIntoDraftPack({
      packId: p1Res.pack.id,
      sourceId: 'ORG-DOC-02',
      documentTitle: 'Unauthorized Mid-Session Injection',
      version: '2026.2',
      publicationDate: '2026-12-01',
      mimeType: 'text/plain',
      uploadedBy: 'admin',
      rawText: 'New modified rule text.',
    });
    expect(mutatePublished.ok).toBe(false);

    // Admin creates v2 pack cleanly instead
    const p2Res = await ingestion.createDraftPack({
      journeyCode: 'ORG_SERVICE_1',
      packVersion: '2.0.0',
      packScope: 'ORGANIZER_APPROVED',
      isPubliclySearchable: false,
    });
    expect(p2Res.ok).toBe(true);
    if (!p2Res.ok) return;

    await ingestion.ingestDocumentIntoDraftPack({
      packId: p2Res.pack.id,
      sourceId: 'ORG-DOC-01',
      documentTitle: 'Official Fertilizer Subsidy Circular v2',
      version: '2026.2',
      publicationDate: '2026-12-10',
      mimeType: 'text/plain',
      isRestricted: true,
      uploadedBy: 'admin',
      rawText: 'Updated Rule v2: New biometric verification added for v2 sessions only.',
    });
    await ingestion.transitionPackLifecycle(p2Res.pack.id, 'REVIEWED', 'reviewer');
    await ingestion.transitionPackLifecycle(p2Res.pack.id, 'APPROVED_PUBLISHED', 'admin');

    // Session pinned to v1 STILL retrieves v1 only and never sees v2's rule silently
    const v1Results = await retrieval.retrieve({
      callerScope: 'PINNED_SESSION',
      pinnedPackId: p1Res.pack.id,
      queryText: 'biometric Jamabandi',
    });
    expect(v1Results.length).toBe(1);
    expect(v1Results[0]!.packVersion).toBe('1.0.0');
    expect(v1Results[0]!.relevantText).not.toContain('Updated Rule v2');

    // Restricted organizer pack documents NEVER leak via PUBLIC_OPEN search
    const openSearch = await retrieval.retrieve({
      callerScope: 'PUBLIC_OPEN',
      journeyCode: 'ORG_SERVICE_1',
      queryText: 'Jamabandi biometric circular',
    });
    expect(openSearch).toHaveLength(0);
  });

  it('keeps dev demo knowledge documents strictly isolated when dev demo flag is false', async () => {
    const retrieval = new KnowledgeRetrievalService();
    const disabledHits = await retrieval.retrieve({
      callerScope: 'PUBLIC_OPEN',
      journeyCode: DEV_JOURNEY_CODE,
      queryText: 'Jamabandi procurement token',
    });
    expect(disabledHits).toHaveLength(0);

    process.env.SERVICE_ALLOW_DEV_DEMO_JOURNEY = 'true';
    const seedPack = await new KnowledgeIngestionService().ensureDevKnowledgeSeed();
    expect(seedPack).not.toBeNull();

    // Even when dev demo is enabled, dev documents remain restricted from PUBLIC_OPEN search
    const openHits = await retrieval.retrieve({
      callerScope: 'PUBLIC_OPEN',
      journeyCode: DEV_JOURNEY_CODE,
      queryText: 'Jamabandi procurement token',
    });
    expect(openHits).toHaveLength(0);

    // Pinned session inside dev journey retrieves source-tagged sections accurately
    const pinnedHits = await retrieval.retrieve({
      callerScope: 'PINNED_SESSION',
      pinnedPackId: seedPack!.id,
      queryText: 'Jamabandi Khasra owner land',
    });
    expect(pinnedHits.length).toBeGreaterThanOrEqual(1);
    expect(pinnedHits[0]!.sourceId).toBe('DEV-DOC-PROC-01');
    expect(pinnedHits[0]!.pageOrSection).toContain('Section 2.2');
  });
});
