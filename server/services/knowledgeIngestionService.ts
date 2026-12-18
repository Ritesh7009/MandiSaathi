import crypto from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../../src/db/index.ts';
import {
  serviceKnowledgeChunks,
  serviceKnowledgeDocuments,
  serviceKnowledgePacks,
} from '../../src/db/schema.ts';
import {
  DEV_JOURNEY_CODE,
  DEV_KNOWLEDGE_DOCS,
  DEV_PACK_VERSION,
  computeDevPackManifestSha,
} from '../../src/db/seedServiceJourneys.ts';
import { ENV } from '../config/env.ts';
import { geminiNavigatorClient } from '../integrations/geminiClient.ts';
import type { LifecycleStatus, PackScope } from '../types/serviceTypes.ts';
import { canTransitionLifecycle } from './journeyRegistryService.ts';

export interface KnowledgePackRecord {
  id: number;
  journeyCode: string;
  packVersion: string;
  packScope: PackScope;
  lifecycleStatus: LifecycleStatus;
  isPubliclySearchable: boolean;
  manifestSha256: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export interface KnowledgeDocumentRecord {
  id: number;
  packId: number;
  sourceId: string;
  documentTitle: string;
  version: string;
  publicationDate: string;
  mimeType: string;
  checksumSha256: string;
  isRestricted: boolean;
  uploadedBy: string;
  createdAt: string;
}

export interface KnowledgeChunkRecord {
  id: number;
  documentId: number;
  packId: number;
  chunkIndex: number;
  pageOrSection: string;
  heading: string;
  relevantText: string;
  language: string;
  embeddingJson: number[] | null;
  tokenCount: number;
}

export interface SectionInput {
  pageOrSection: string;
  heading?: string;
  relevantText: string;
  language?: string;
  embeddingJson?: number[] | null;
}

// Isolated in-memory store for non-DB unit/Supertest runs
const memoryPacks = new Map<number, KnowledgePackRecord>();
const memoryDocs = new Map<number, KnowledgeDocumentRecord>();
const memoryChunks = new Map<number, KnowledgeChunkRecord>();
let nextPackId = 1;
let nextDocId = 1;
let nextChunkId = 1;
let seededDevKnowledge = false;

export function resetMemoryKnowledgeForTests() {
  memoryPacks.clear();
  memoryDocs.clear();
  memoryChunks.clear();
  nextPackId = 1;
  nextDocId = 1;
  nextChunkId = 1;
  seededDevKnowledge = false;
}

export function getMemoryKnowledgeStores() {
  return { memoryPacks, memoryDocs, memoryChunks };
}

export function chunkPlainText(
  rawText: string,
  options?: { maxChars?: number; defaultSectionPrefix?: string; language?: string },
): SectionInput[] {
  const maxChars = Math.max(250, options?.maxChars ?? 900);
  const prefix = options?.defaultSectionPrefix || 'Section';
  const language = options?.language || 'en';
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: SectionInput[] = [];
  let buffer = '';
  let sectionIdx = 1;

  for (const para of paragraphs) {
    if (buffer && buffer.length + para.length + 2 > maxChars) {
      chunks.push({
        pageOrSection: `${prefix} ${sectionIdx}`,
        heading: `${prefix} ${sectionIdx}`,
        relevantText: buffer,
        language,
      });
      sectionIdx += 1;
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }

  if (buffer) {
    chunks.push({
      pageOrSection: `${prefix} ${sectionIdx}`,
      heading: `${prefix} ${sectionIdx}`,
      relevantText: buffer,
      language,
    });
  }

  return chunks;
}

export async function extractDocumentSections(input: {
  buffer?: Buffer;
  rawText?: string;
  mimeType: string;
  sections?: SectionInput[];
  language?: string;
}): Promise<SectionInput[]> {
  if (input.sections && input.sections.length > 0) {
    return input.sections
      .map((s) => ({
        pageOrSection: s.pageOrSection.trim() || 'Section 1',
        heading: (s.heading || '').trim(),
        relevantText: s.relevantText.trim(),
        language: s.language || input.language || 'en',
        embeddingJson: s.embeddingJson ?? null,
      }))
      .filter((s) => s.relevantText.length > 0);
  }

  const mime = (input.mimeType || 'text/plain').toLowerCase();

  if (mime.includes('pdf') && input.buffer) {
    const pdfParseModule = await import('pdf-parse');
    const PDFParse = (pdfParseModule as unknown as { PDFParse?: new (opts: { data: Buffer }) => { getText(): Promise<{ text: string }> } }).PDFParse;
    if (PDFParse) {
      const parser = new PDFParse({ data: input.buffer });
      const result = await parser.getText();
      return chunkPlainText(result.text || '', { defaultSectionPrefix: 'PDF Page/Section', language: input.language });
    }
    const legacyFn = (pdfParseModule as unknown as { default?: (buf: Buffer) => Promise<{ text: string }> }).default;
    if (typeof legacyFn === 'function') {
      const parsed = await legacyFn(input.buffer);
      return chunkPlainText(parsed.text || '', { defaultSectionPrefix: 'PDF Section', language: input.language });
    }
    throw new Error('PDF parser unavailable in current runtime.');
  }

  const text = input.rawText ?? (input.buffer ? input.buffer.toString('utf8') : '');
  if (mime.includes('json')) {
    const parsedJson = JSON.parse(text) as unknown;
    if (Array.isArray(parsedJson)) {
      return parsedJson
        .map((row, idx) => {
          const obj = row as Record<string, unknown>;
          return {
            pageOrSection: String(obj.pageOrSection || obj.section || `Entry ${idx + 1}`),
            heading: String(obj.heading || obj.title || ''),
            relevantText: String(obj.relevantText || obj.text || obj.content || '').trim(),
            language: String(obj.language || input.language || 'en'),
          };
        })
        .filter((s) => s.relevantText.length > 0);
    }
  }

  return chunkPlainText(text, { defaultSectionPrefix: 'Section', language: input.language });
}

export class KnowledgeIngestionService {
  async ensureDevKnowledgeSeed(): Promise<KnowledgePackRecord | null> {
    if (!ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY) {
      return null;
    }

    if (!isDatabaseConfigured()) {
      if (seededDevKnowledge) {
        for (const p of memoryPacks.values()) {
          if (p.journeyCode === DEV_JOURNEY_CODE && p.packVersion === DEV_PACK_VERSION) {
            return p;
          }
        }
      }
      seededDevKnowledge = true;
      const pack: KnowledgePackRecord = {
        id: nextPackId++,
        journeyCode: DEV_JOURNEY_CODE,
        packVersion: DEV_PACK_VERSION,
        packScope: 'DEVELOPMENT_DEMO',
        lifecycleStatus: 'APPROVED_PUBLISHED',
        isPubliclySearchable: false,
        manifestSha256: computeDevPackManifestSha(),
        approvedBy: 'SYSTEM_DEV_SEED',
        approvedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      memoryPacks.set(pack.id, pack);

      for (const docSeed of DEV_KNOWLEDGE_DOCS) {
        const doc: KnowledgeDocumentRecord = {
          id: nextDocId++,
          packId: pack.id,
          sourceId: docSeed.sourceId,
          documentTitle: docSeed.documentTitle,
          version: docSeed.version,
          publicationDate: docSeed.publicationDate,
          mimeType: 'application/json',
          checksumSha256: crypto
            .createHash('sha256')
            .update(JSON.stringify(docSeed))
            .digest('hex'),
          isRestricted: true,
          uploadedBy: 'SYSTEM_DEV_SEED',
          createdAt: new Date().toISOString(),
        };
        memoryDocs.set(doc.id, doc);

        docSeed.sections.forEach((sec, idx) => {
          const chunk: KnowledgeChunkRecord = {
            id: nextChunkId++,
            documentId: doc.id,
            packId: pack.id,
            chunkIndex: idx,
            pageOrSection: sec.pageOrSection,
            heading: sec.heading,
            relevantText: sec.relevantText,
            language: sec.language,
            embeddingJson: null,
            tokenCount: sec.relevantText.split(/\s+/).length,
          };
          memoryChunks.set(chunk.id, chunk);
        });
      }
      return pack;
    }

    const existingPacks = await db
      .select()
      .from(serviceKnowledgePacks)
      .where(
        and(
          eq(serviceKnowledgePacks.journeyCode, DEV_JOURNEY_CODE),
          eq(serviceKnowledgePacks.packVersion, DEV_PACK_VERSION),
        ),
      );

    let packRow = existingPacks[0];
    if (!packRow) {
      const [inserted] = await db
        .insert(serviceKnowledgePacks)
        .values({
          journeyCode: DEV_JOURNEY_CODE,
          packVersion: DEV_PACK_VERSION,
          packScope: 'DEVELOPMENT_DEMO',
          lifecycleStatus: 'APPROVED_PUBLISHED',
          isPubliclySearchable: false,
          manifestSha256: computeDevPackManifestSha(),
          approvedBy: 'SYSTEM_DEV_SEED',
          approvedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning();
      packRow = inserted;
      if (!packRow) {
        const retry = await db
          .select()
          .from(serviceKnowledgePacks)
          .where(
            and(
              eq(serviceKnowledgePacks.journeyCode, DEV_JOURNEY_CODE),
              eq(serviceKnowledgePacks.packVersion, DEV_PACK_VERSION),
            ),
          );
        packRow = retry[0];
      }
    }

    if (!packRow) return null;

    const existingDocs = await db
      .select({ id: serviceKnowledgeDocuments.id })
      .from(serviceKnowledgeDocuments)
      .where(eq(serviceKnowledgeDocuments.packId, packRow.id));

    if (existingDocs.length === 0) {
      for (const docSeed of DEV_KNOWLEDGE_DOCS) {
        const [docRow] = await db
          .insert(serviceKnowledgeDocuments)
          .values({
            packId: packRow.id,
            sourceId: docSeed.sourceId,
            documentTitle: docSeed.documentTitle,
            version: docSeed.version,
            publicationDate: docSeed.publicationDate,
            mimeType: 'application/json',
            checksumSha256: crypto
              .createHash('sha256')
              .update(JSON.stringify(docSeed))
              .digest('hex'),
            isRestricted: true,
            uploadedBy: 'SYSTEM_DEV_SEED',
          })
          .returning();

        if (docRow) {
          for (let idx = 0; idx < docSeed.sections.length; idx++) {
            const sec = docSeed.sections[idx]!;
            const searchContent = `${sec.heading} ${sec.relevantText}`;
            await db.insert(serviceKnowledgeChunks).values({
              documentId: docRow.id,
              packId: packRow.id,
              chunkIndex: idx,
              pageOrSection: sec.pageOrSection,
              heading: sec.heading,
              relevantText: sec.relevantText,
              language: sec.language,
              searchVector: sql`to_tsvector('simple', ${searchContent})`,
              tokenCount: sec.relevantText.split(/\s+/).length,
            });
          }
        }
      }
    }

    return {
      id: packRow.id,
      journeyCode: packRow.journeyCode,
      packVersion: packRow.packVersion,
      packScope: packRow.packScope as PackScope,
      lifecycleStatus: packRow.lifecycleStatus as LifecycleStatus,
      isPubliclySearchable: packRow.isPubliclySearchable,
      manifestSha256: packRow.manifestSha256,
      approvedBy: packRow.approvedBy,
      approvedAt: packRow.approvedAt ? packRow.approvedAt.toISOString() : null,
      createdAt: packRow.createdAt.toISOString(),
    };
  }

  async createDraftPack(input: {
    journeyCode: string;
    packVersion: string;
    packScope: PackScope;
    isPubliclySearchable?: boolean;
  }): Promise<{ ok: true; pack: KnowledgePackRecord } | { ok: false; error: string }> {
    const manifestSha = crypto
      .createHash('sha256')
      .update(`${input.journeyCode}:${input.packVersion}:${Date.now()}`)
      .digest('hex');

    if (!isDatabaseConfigured()) {
      for (const p of memoryPacks.values()) {
        if (p.journeyCode === input.journeyCode && p.packVersion === input.packVersion) {
          return {
            ok: false,
            error: `Knowledge pack ${input.journeyCode}@${input.packVersion} already exists and is immutable.`,
          };
        }
      }
      const pack: KnowledgePackRecord = {
        id: nextPackId++,
        journeyCode: input.journeyCode,
        packVersion: input.packVersion,
        packScope: input.packScope,
        lifecycleStatus: 'DRAFT',
        isPubliclySearchable: Boolean(input.isPubliclySearchable),
        manifestSha256: manifestSha,
        approvedBy: null,
        approvedAt: null,
        createdAt: new Date().toISOString(),
      };
      memoryPacks.set(pack.id, pack);
      return { ok: true, pack };
    }

    const dup = await db
      .select({ id: serviceKnowledgePacks.id })
      .from(serviceKnowledgePacks)
      .where(
        and(
          eq(serviceKnowledgePacks.journeyCode, input.journeyCode),
          eq(serviceKnowledgePacks.packVersion, input.packVersion),
        ),
      );
    if (dup.length > 0) {
      return {
        ok: false,
        error: `Knowledge pack ${input.journeyCode}@${input.packVersion} already exists and cannot be overwritten.`,
      };
    }

    const [row] = await db
      .insert(serviceKnowledgePacks)
      .values({
        journeyCode: input.journeyCode,
        packVersion: input.packVersion,
        packScope: input.packScope,
        lifecycleStatus: 'DRAFT',
        isPubliclySearchable: Boolean(input.isPubliclySearchable),
        manifestSha256: manifestSha,
      })
      .returning();

    return {
      ok: true,
      pack: {
        id: row!.id,
        journeyCode: row!.journeyCode,
        packVersion: row!.packVersion,
        packScope: row!.packScope as PackScope,
        lifecycleStatus: row!.lifecycleStatus as LifecycleStatus,
        isPubliclySearchable: row!.isPubliclySearchable,
        manifestSha256: row!.manifestSha256,
        approvedBy: row!.approvedBy,
        approvedAt: row!.approvedAt ? row!.approvedAt.toISOString() : null,
        createdAt: row!.createdAt.toISOString(),
      },
    };
  }

  async ingestDocumentIntoDraftPack(input: {
    packId: number;
    sourceId: string;
    documentTitle: string;
    version: string;
    publicationDate: string;
    mimeType: string;
    isRestricted?: boolean;
    uploadedBy: string;
    rawText?: string;
    buffer?: Buffer;
    sections?: SectionInput[];
    language?: string;
  }): Promise<
    | { ok: true; document: KnowledgeDocumentRecord; chunksInserted: number }
    | { ok: false; error: string }
  > {
    const sections = await extractDocumentSections({
      rawText: input.rawText,
      buffer: input.buffer,
      mimeType: input.mimeType,
      sections: input.sections,
      language: input.language,
    });

    if (sections.length === 0) {
      return { ok: false, error: 'Document yielded zero extractable text sections.' };
    }

    // Generate embeddings at most once per chunk during draft ingestion if configured (free-tier safe fallback to FTS)
    if (geminiNavigatorClient.isEmbeddingConfigured()) {
      for (const sec of sections) {
        if (!sec.embeddingJson) {
          const embRes = await geminiNavigatorClient.embedText(`${sec.heading || ''}\n${sec.relevantText}`);
          if (embRes.ok) {
            sec.embeddingJson = embRes.values;
          } else {
            break;
          }
        }
      }
    }

    const checksumSha = crypto
      .createHash('sha256')
      .update(sections.map((s) => `${s.pageOrSection}:${s.relevantText}`).join('\n'))
      .digest('hex');

    if (!isDatabaseConfigured()) {
      const pack = memoryPacks.get(input.packId);
      if (!pack) {
        return { ok: false, error: `Knowledge pack #${input.packId} not found.` };
      }
      if (pack.lifecycleStatus !== 'DRAFT') {
        return {
          ok: false,
          error: `Knowledge pack ${pack.packVersion} is ${pack.lifecycleStatus} and immutable. Create a new pack version to add documents.`,
        };
      }
      for (const d of memoryDocs.values()) {
        if (d.packId === pack.id && d.sourceId === input.sourceId) {
          return { ok: false, error: `Source ID ${input.sourceId} already exists in pack ${pack.packVersion}.` };
        }
      }

      const doc: KnowledgeDocumentRecord = {
        id: nextDocId++,
        packId: pack.id,
        sourceId: input.sourceId,
        documentTitle: input.documentTitle,
        version: input.version,
        publicationDate: input.publicationDate,
        mimeType: input.mimeType,
        checksumSha256: checksumSha,
        isRestricted: input.isRestricted ?? true,
        uploadedBy: input.uploadedBy,
        createdAt: new Date().toISOString(),
      };
      memoryDocs.set(doc.id, doc);

      sections.forEach((sec, idx) => {
        const chunk: KnowledgeChunkRecord = {
          id: nextChunkId++,
          documentId: doc.id,
          packId: pack.id,
          chunkIndex: idx,
          pageOrSection: sec.pageOrSection,
          heading: sec.heading || '',
          relevantText: sec.relevantText,
          language: sec.language || 'en',
          embeddingJson: sec.embeddingJson ?? null,
          tokenCount: sec.relevantText.split(/\s+/).length,
        };
        memoryChunks.set(chunk.id, chunk);
      });

      return { ok: true, document: doc, chunksInserted: sections.length };
    }

    const [packRow] = await db
      .select()
      .from(serviceKnowledgePacks)
      .where(eq(serviceKnowledgePacks.id, input.packId));

    if (!packRow) {
      return { ok: false, error: `Knowledge pack #${input.packId} not found.` };
    }
    if (packRow.lifecycleStatus !== 'DRAFT') {
      return {
        ok: false,
        error: `Knowledge pack ${packRow.packVersion} is ${packRow.lifecycleStatus} and immutable. Create a new pack version.`,
      };
    }

    const result = await db.transaction(async (tx) => {
      const [docRow] = await tx
        .insert(serviceKnowledgeDocuments)
        .values({
          packId: packRow.id,
          sourceId: input.sourceId,
          documentTitle: input.documentTitle,
          version: input.version,
          publicationDate: input.publicationDate,
          mimeType: input.mimeType,
          checksumSha256: checksumSha,
          isRestricted: input.isRestricted ?? true,
          uploadedBy: input.uploadedBy,
        })
        .returning();

      for (let idx = 0; idx < sections.length; idx++) {
        const sec = sections[idx]!;
        const searchContent = `${sec.heading || ''} ${sec.relevantText}`;
        await tx.insert(serviceKnowledgeChunks).values({
          documentId: docRow!.id,
          packId: packRow.id,
          chunkIndex: idx,
          pageOrSection: sec.pageOrSection,
          heading: sec.heading || '',
          relevantText: sec.relevantText,
          language: sec.language || 'en',
          searchVector: sql`to_tsvector('simple', ${searchContent})`,
          embeddingJson: sec.embeddingJson ?? null,
          tokenCount: sec.relevantText.split(/\s+/).length,
        });
      }

      return docRow!;
    });

    return {
      ok: true,
      document: {
        id: result.id,
        packId: result.packId,
        sourceId: result.sourceId,
        documentTitle: result.documentTitle,
        version: result.version,
        publicationDate: result.publicationDate,
        mimeType: result.mimeType,
        checksumSha256: result.checksumSha256,
        isRestricted: result.isRestricted,
        uploadedBy: result.uploadedBy,
        createdAt: result.createdAt.toISOString(),
      },
      chunksInserted: sections.length,
    };
  }

  async transitionPackLifecycle(
    packId: number,
    nextStatus: LifecycleStatus,
    actor: string,
  ): Promise<{ ok: true; pack: KnowledgePackRecord } | { ok: false; error: string }> {
    if (!isDatabaseConfigured()) {
      const pack = memoryPacks.get(packId);
      if (!pack) return { ok: false, error: `Knowledge pack #${packId} not found.` };
      if (!canTransitionLifecycle(pack.lifecycleStatus, nextStatus)) {
        return {
          ok: false,
          error: `Illegal pack lifecycle transition from ${pack.lifecycleStatus} to ${nextStatus}.`,
        };
      }
      if (nextStatus === 'APPROVED_PUBLISHED') {
        const docs = Array.from(memoryDocs.values()).filter((d) => d.packId === packId);
        if (docs.length === 0) {
          return { ok: false, error: 'Cannot publish an empty knowledge pack without approved documents.' };
        }
      }
      const updated: KnowledgePackRecord = {
        ...pack,
        lifecycleStatus: nextStatus,
        approvedBy: nextStatus === 'APPROVED_PUBLISHED' ? actor : pack.approvedBy,
        approvedAt: nextStatus === 'APPROVED_PUBLISHED' ? new Date().toISOString() : pack.approvedAt,
      };
      memoryPacks.set(packId, updated);
      return { ok: true, pack: updated };
    }

    const [packRow] = await db
      .select()
      .from(serviceKnowledgePacks)
      .where(eq(serviceKnowledgePacks.id, packId));

    if (!packRow) return { ok: false, error: `Knowledge pack #${packId} not found.` };
    const current = packRow.lifecycleStatus as LifecycleStatus;
    if (!canTransitionLifecycle(current, nextStatus)) {
      return { ok: false, error: `Illegal pack lifecycle transition from ${current} to ${nextStatus}.` };
    }
    if (nextStatus === 'APPROVED_PUBLISHED') {
      const docs = await db
        .select({ id: serviceKnowledgeDocuments.id })
        .from(serviceKnowledgeDocuments)
        .where(eq(serviceKnowledgeDocuments.packId, packId));
      if (docs.length === 0) {
        return { ok: false, error: 'Cannot publish an empty knowledge pack without approved documents.' };
      }
    }

    const [updated] = await db
      .update(serviceKnowledgePacks)
      .set({
        lifecycleStatus: nextStatus,
        ...(nextStatus === 'APPROVED_PUBLISHED' ? { approvedBy: actor, approvedAt: new Date() } : {}),
      })
      .where(eq(serviceKnowledgePacks.id, packId))
      .returning();

    return {
      ok: true,
      pack: {
        id: updated!.id,
        journeyCode: updated!.journeyCode,
        packVersion: updated!.packVersion,
        packScope: updated!.packScope as PackScope,
        lifecycleStatus: updated!.lifecycleStatus as LifecycleStatus,
        isPubliclySearchable: updated!.isPubliclySearchable,
        manifestSha256: updated!.manifestSha256,
        approvedBy: updated!.approvedBy,
        approvedAt: updated!.approvedAt ? updated!.approvedAt.toISOString() : null,
        createdAt: updated!.createdAt.toISOString(),
      },
    };
  }

  async getLatestPublishedPackForJourney(journeyCode: string): Promise<{
    pack: KnowledgePackRecord;
    documents: KnowledgeDocumentRecord[];
  } | null> {
    if (journeyCode === DEV_JOURNEY_CODE && ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY) {
      await this.ensureDevKnowledgeSeed();
    }

    if (!isDatabaseConfigured()) {
      const packs = Array.from(memoryPacks.values())
        .filter((p) => p.journeyCode === journeyCode && p.lifecycleStatus === 'APPROVED_PUBLISHED')
        .filter((p) => p.packScope !== 'DEVELOPMENT_DEMO' || ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY)
        .sort((a, b) => b.id - a.id);

      const latest = packs[0];
      if (!latest) return null;
      const docs = Array.from(memoryDocs.values()).filter((d) => d.packId === latest.id);
      return { pack: latest, documents: docs };
    }

    const packs = await db
      .select()
      .from(serviceKnowledgePacks)
      .where(
        and(
          eq(serviceKnowledgePacks.journeyCode, journeyCode),
          eq(serviceKnowledgePacks.lifecycleStatus, 'APPROVED_PUBLISHED'),
        ),
      )
      .orderBy(desc(serviceKnowledgePacks.id));

    const matching = packs.find(
      (p) => p.packScope !== 'DEVELOPMENT_DEMO' || ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY,
    );
    if (!matching) return null;

    const docs = await db
      .select()
      .from(serviceKnowledgeDocuments)
      .where(eq(serviceKnowledgeDocuments.packId, matching.id));

    return {
      pack: {
        id: matching.id,
        journeyCode: matching.journeyCode,
        packVersion: matching.packVersion,
        packScope: matching.packScope as PackScope,
        lifecycleStatus: matching.lifecycleStatus as LifecycleStatus,
        isPubliclySearchable: matching.isPubliclySearchable,
        manifestSha256: matching.manifestSha256,
        approvedBy: matching.approvedBy,
        approvedAt: matching.approvedAt ? matching.approvedAt.toISOString() : null,
        createdAt: matching.createdAt.toISOString(),
      },
      documents: docs.map((d) => ({
        id: d.id,
        packId: d.packId,
        sourceId: d.sourceId,
        documentTitle: d.documentTitle,
        version: d.version,
        publicationDate: d.publicationDate,
        mimeType: d.mimeType,
        checksumSha256: d.checksumSha256,
        isRestricted: d.isRestricted,
        uploadedBy: d.uploadedBy,
        createdAt: d.createdAt.toISOString(),
      })),
    };
  }
}

export const knowledgeIngestionService = new KnowledgeIngestionService();
