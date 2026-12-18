import crypto from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../../src/db/index.ts';
import {
  serviceKnowledgeChunks,
  serviceKnowledgeDocuments,
  serviceKnowledgePacks,
} from '../../src/db/schema.ts';
import { ENV } from '../config/env.ts';
import type { ClaimVerification, PackScope, SourceCitation } from '../types/serviceTypes.ts';
import {
  getMemoryKnowledgeStores,
  knowledgeIngestionService,
} from './knowledgeIngestionService.ts';

export interface CachedKnowledgeExplanation {
  safeReplyText: string;
  claimVerifications: ClaimVerification[];
  citations: SourceCitation[];
  allSupported: boolean;
  expiresAt: number;
}

const knowledgeResponseCache = new Map<string, CachedKnowledgeExplanation>();

export function buildKnowledgeCacheKey(input: {
  journeyCode: string;
  packId: number;
  language: string;
  normalizedQuestion: string;
  chunkIds: number[];
}): string {
  const payload = [
    input.journeyCode,
    String(input.packId),
    input.language.slice(0, 5).toLowerCase(),
    input.normalizedQuestion.trim().toLowerCase().replace(/\s+/g, ' '),
    [...input.chunkIds].sort((a, b) => a - b).join(','),
  ].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function getCachedKnowledgeExplanation(key: string): CachedKnowledgeExplanation | null {
  if (ENV.GEMINI_RESPONSE_CACHE_TTL_MS <= 0) return null;
  const hit = knowledgeResponseCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    knowledgeResponseCache.delete(key);
    return null;
  }
  return hit;
}

export function setCachedKnowledgeExplanation(
  key: string,
  entry: Omit<CachedKnowledgeExplanation, 'expiresAt'>,
): void {
  if (ENV.GEMINI_RESPONSE_CACHE_TTL_MS <= 0) return;
  if (knowledgeResponseCache.size > 500) {
    const oldestKey = knowledgeResponseCache.keys().next().value;
    if (oldestKey) knowledgeResponseCache.delete(oldestKey);
  }
  knowledgeResponseCache.set(key, {
    ...entry,
    expiresAt: Date.now() + ENV.GEMINI_RESPONSE_CACHE_TTL_MS,
  });
}

export function clearKnowledgeResponseCacheForTests(): void {
  knowledgeResponseCache.clear();
}

export type RetrievalCallerScope = 'PINNED_SESSION' | 'PUBLIC_OPEN' | 'ADMIN_AUDIT';

export interface RetrievedChunkResult {
  chunkId: number;
  documentId: number;
  packId: number;
  packVersion: string;
  packScope: PackScope;
  sourceId: string;
  documentTitle: string;
  version: string;
  publicationDate: string;
  pageOrSection: string;
  heading: string;
  relevantText: string;
  language: string;
  relevanceRankScore: number;
}

const STOPWORDS = new Set([
  'the',
  'is',
  'at',
  'which',
  'on',
  'a',
  'an',
  'for',
  'to',
  'of',
  'in',
  'and',
  'or',
  'how',
  'what',
  'my',
  'i',
  'me',
  'do',
  'have',
  'can',
  'need',
  'क्या',
  'है',
  'के',
  'लिए',
  'में',
  'और',
  'का',
  'की',
  'को',
  'से',
  'मैं',
  'मुझे',
  'बताएं',
  'ਕੀ',
  'ਹੈ',
  'ਲਈ',
  'ਵਿੱਚ',
]);

export function tokenizeSearchTerms(rawQuery: string): string[] {
  return rawQuery
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function computeLexicalScore(terms: string[], docText: string, heading: string, section: string): number {
  if (terms.length === 0) return 0;
  const hayText = docText.toLowerCase();
  const hayHeading = `${heading} ${section}`.toLowerCase();
  let matched = 0;
  let weighted = 0;

  for (const term of terms) {
    const inHeading = hayHeading.includes(term);
    const inBody = hayText.includes(term);
    if (inHeading || inBody) {
      matched += 1;
      weighted += inHeading ? 1.5 : 1.0;
    }
  }

  return matched === 0 ? 0 : Math.min(1, weighted / Math.max(terms.length, 2));
}

export class KnowledgeRetrievalService {
  async retrieve(input: {
    callerScope: RetrievalCallerScope;
    pinnedPackId?: number;
    journeyCode?: string;
    queryText: string;
    expandedTerms?: string[];
    queryEmbedding?: number[] | null;
    limit?: number;
    minScore?: number;
  }): Promise<RetrievedChunkResult[]> {
    const limit = Math.min(10, Math.max(1, input.limit ?? 5));
    const minScore = input.minScore ?? 0.12;
    const rawCombined = [input.queryText, ...(input.expandedTerms || [])].join(' ');
    const terms = Array.from(new Set(tokenizeSearchTerms(rawCombined)));

    if (terms.length === 0 && !input.queryEmbedding) {
      return [];
    }

    if (input.callerScope === 'PINNED_SESSION' && !input.pinnedPackId) {
      throw new Error('pinnedPackId is strictly required for PINNED_SESSION retrieval.');
    }

    if (ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY) {
      await knowledgeIngestionService.ensureDevKnowledgeSeed();
    }

    if (!isDatabaseConfigured()) {
      const { memoryPacks, memoryDocs, memoryChunks } = getMemoryKnowledgeStores();
      const scored: RetrievedChunkResult[] = [];

      for (const chunk of memoryChunks.values()) {
        const pack = memoryPacks.get(chunk.packId);
        const doc = memoryDocs.get(chunk.documentId);
        if (!pack || !doc) continue;

        if (input.callerScope === 'PINNED_SESSION') {
          if (pack.id !== input.pinnedPackId) continue;
        } else if (input.callerScope === 'PUBLIC_OPEN') {
          if (pack.lifecycleStatus !== 'APPROVED_PUBLISHED') continue;
          if (!pack.isPubliclySearchable || doc.isRestricted) continue;
          if (pack.packScope === 'DEVELOPMENT_DEMO' && !ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY) continue;
          if (input.journeyCode && pack.journeyCode !== input.journeyCode) continue;
        } else if (input.callerScope === 'ADMIN_AUDIT') {
          if (input.pinnedPackId && pack.id !== input.pinnedPackId) continue;
          if (input.journeyCode && pack.journeyCode !== input.journeyCode) continue;
        }

        const lexScore = computeLexicalScore(terms, chunk.relevantText, chunk.heading, chunk.pageOrSection);
        const vecScore =
          input.queryEmbedding && chunk.embeddingJson
            ? Math.max(0, cosineSimilarity(input.queryEmbedding, chunk.embeddingJson))
            : 0;
        const relevanceRankScore =
          vecScore > 0 ? Math.min(1, lexScore * 0.55 + vecScore * 0.45) : lexScore;

        if (relevanceRankScore >= minScore) {
          scored.push({
            chunkId: chunk.id,
            documentId: doc.id,
            packId: pack.id,
            packVersion: pack.packVersion,
            packScope: pack.packScope,
            sourceId: doc.sourceId,
            documentTitle: doc.documentTitle,
            version: doc.version,
            publicationDate: doc.publicationDate,
            pageOrSection: chunk.pageOrSection,
            heading: chunk.heading,
            relevantText: chunk.relevantText,
            language: chunk.language,
            relevanceRankScore: Number(relevanceRankScore.toFixed(4)),
          });
        }
      }

      return scored.sort((a, b) => b.relevanceRankScore - a.relevanceRankScore).slice(0, limit);
    }

    // PostgreSQL retrieval: pinned pack OR strictly scoped public approved non-restricted docs
    const tsTerms = terms
      .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ''))
      .filter((t) => t.length >= 2);
    const tsQueryExpr = tsTerms.join(' | ');
    const rows = await db
      .select({
        chunkId: serviceKnowledgeChunks.id,
        documentId: serviceKnowledgeDocuments.id,
        packId: serviceKnowledgePacks.id,
        packVersion: serviceKnowledgePacks.packVersion,
        packScope: serviceKnowledgePacks.packScope,
        lifecycleStatus: serviceKnowledgePacks.lifecycleStatus,
        isPubliclySearchable: serviceKnowledgePacks.isPubliclySearchable,
        isRestricted: serviceKnowledgeDocuments.isRestricted,
        journeyCode: serviceKnowledgePacks.journeyCode,
        sourceId: serviceKnowledgeDocuments.sourceId,
        documentTitle: serviceKnowledgeDocuments.documentTitle,
        version: serviceKnowledgeDocuments.version,
        publicationDate: serviceKnowledgeDocuments.publicationDate,
        pageOrSection: serviceKnowledgeChunks.pageOrSection,
        heading: serviceKnowledgeChunks.heading,
        relevantText: serviceKnowledgeChunks.relevantText,
        language: serviceKnowledgeChunks.language,
        embeddingJson: serviceKnowledgeChunks.embeddingJson,
        ftsRank: tsQueryExpr
          ? sql<number>`ts_rank_cd(${serviceKnowledgeChunks.searchVector}, to_tsquery('simple', ${tsQueryExpr}))`
          : sql<number>`0`,
      })
      .from(serviceKnowledgeChunks)
      .innerJoin(serviceKnowledgeDocuments, eq(serviceKnowledgeChunks.documentId, serviceKnowledgeDocuments.id))
      .innerJoin(serviceKnowledgePacks, eq(serviceKnowledgeChunks.packId, serviceKnowledgePacks.id))
      .where(
        input.callerScope === 'PINNED_SESSION'
          ? eq(serviceKnowledgePacks.id, input.pinnedPackId!)
          : input.callerScope === 'PUBLIC_OPEN'
          ? and(
              eq(serviceKnowledgePacks.lifecycleStatus, 'APPROVED_PUBLISHED'),
              eq(serviceKnowledgePacks.isPubliclySearchable, true),
              eq(serviceKnowledgeDocuments.isRestricted, false),
              ...(input.journeyCode ? [eq(serviceKnowledgePacks.journeyCode, input.journeyCode)] : []),
            )
          : input.pinnedPackId
          ? eq(serviceKnowledgePacks.id, input.pinnedPackId)
          : undefined,
      );

    const ranked: RetrievedChunkResult[] = [];
    for (const row of rows) {
      if (
        input.callerScope === 'PUBLIC_OPEN' &&
        row.packScope === 'DEVELOPMENT_DEMO' &&
        !ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY
      ) {
        continue;
      }

      const lexScore = computeLexicalScore(terms, row.relevantText, row.heading, row.pageOrSection);
      const ftsNorm = Math.min(1, Number(row.ftsRank || 0) * 2.5);
      const vecScore =
        input.queryEmbedding && Array.isArray(row.embeddingJson)
          ? Math.max(0, cosineSimilarity(input.queryEmbedding, row.embeddingJson))
          : 0;
      const baseTextScore = Math.max(lexScore, ftsNorm);
      const relevanceRankScore = vecScore > 0 ? Math.min(1, baseTextScore * 0.55 + vecScore * 0.45) : baseTextScore;

      if (relevanceRankScore >= minScore) {
        ranked.push({
          chunkId: row.chunkId,
          documentId: row.documentId,
          packId: row.packId,
          packVersion: row.packVersion,
          packScope: row.packScope as PackScope,
          sourceId: row.sourceId,
          documentTitle: row.documentTitle,
          version: row.version,
          publicationDate: row.publicationDate,
          pageOrSection: row.pageOrSection,
          heading: row.heading,
          relevantText: row.relevantText,
          language: row.language,
          relevanceRankScore: Number(relevanceRankScore.toFixed(4)),
        });
      }
    }

    return ranked.sort((a, b) => b.relevanceRankScore - a.relevanceRankScore).slice(0, limit);
  }

  toCitations(chunks: RetrievedChunkResult[]): SourceCitation[] {
    return chunks.map((c) => ({
      sourceId: c.sourceId,
      documentTitle: c.documentTitle,
      version: c.version,
      pageOrSection: c.pageOrSection,
      relevantText: c.relevantText,
      packScope: c.packScope,
      relevanceScore: c.relevanceRankScore,
    }));
  }
}

export const knowledgeRetrievalService = new KnowledgeRetrievalService();
