import crypto from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../../src/db/index.ts';
import { serviceAiUsageLedger } from '../../src/db/schema.ts';

export type AiProviderName = 'GEMINI';

export interface AiBudgetReservation {
  usageDateUtc: string;
  provider: AiProviderName;
  accountScope: string;
  model: string;
  estimatedTokens: number;
  storageMode: 'POSTGRESQL' | 'MEMORY';
}

export interface AiModelUsageBreakdown {
  model: string;
  requestCount: number;
  reservedTokens: number;
  actualInputTokens: number | null;
  actualOutputTokens: number | null;
  totalConsumedTokens: number;
  failedRequestCount: number;
  missingUsageCount: number;
  deterministicSkips: number;
  knowledgeCacheHits: number;
}

export interface AiBudgetStatusSnapshot {
  utcDay: string;
  provider: AiProviderName;
  accountScope: string;
  persistenceMode: 'POSTGRESQL' | 'MEMORY';
  requestsUsed: number;
  maxDailyRequests: number;
  reservedTokens: number;
  actualInputTokens: number;
  actualOutputTokens: number;
  tokensUsed: number;
  effectiveTokensCommitted: number;
  maxDailyTokens: number;
  failedRequests: number;
  missingUsageCount: number;
  deterministicSkips: number;
  knowledgeCacheHits: number;
  withinBudget: boolean;
  byModel: AiModelUsageBreakdown[];
}

export interface ReserveBudgetResult {
  ok: true;
  reservation: AiBudgetReservation;
}

export interface ReserveBudgetFailure {
  ok: false;
  reason: 'REQUEST_LIMIT' | 'TOKEN_LIMIT';
  message: string;
  status: AiBudgetStatusSnapshot;
}

interface MemoryLedgerRow {
  usageDateUtc: string;
  provider: AiProviderName;
  accountScope: string;
  model: string;
  requestCount: number;
  reservedTokens: number;
  actualInputTokens: number;
  actualOutputTokens: number;
  totalConsumedTokens: number;
  failedRequestCount: number;
  missingUsageCount: number;
  deterministicSkips: number;
  knowledgeCacheHits: number;
  updatedAt: Date;
}

const memoryRows = new Map<string, MemoryLedgerRow>();

function rowKey(utcDay: string, provider: string, accountScope: string, model: string): string {
  return `${utcDay}|${provider}|${accountScope}|${model}`;
}

export function getCurrentUtcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Derives a non-reversible account scope tag from the API key so multiple
 * provider keys / accounts never share or leak raw secrets in the ledger.
 */
export function computeAiAccountScope(apiKey: string | undefined | null): string {
  const trimmed = (apiKey || '').trim();
  if (!trimmed) return 'unconfigured';
  return `acct_${crypto.createHash('sha256').update(trimmed).digest('hex').slice(0, 12)}`;
}

/**
 * Conservative token estimator (~4 chars per token for ASCII/mixed text,
 * higher density for Indic scripts) plus requested output cap.
 */
export function estimateRequestTokens(promptText: string, maxOutputTokens: number): number {
  const charLen = Math.max(0, promptText.length);
  const nonAsciiCount = (promptText.match(/[^\x00-\x7F]/g) || []).length;
  const asciiCount = charLen - nonAsciiCount;
  const estimatedInput = Math.ceil(asciiCount / 4) + Math.ceil(nonAsciiCount / 1.5) + 32;
  const safeOutputCap = Math.max(0, Math.floor(maxOutputTokens || 0));
  return Math.max(16, estimatedInput + safeOutputCap);
}

export function buildBudgetExhaustedMessage(
  reason: 'REQUEST_LIMIT' | 'TOKEN_LIMIT',
  used: number,
  max: number,
  language = 'en',
): string {
  const code = language.slice(0, 2).toLowerCase();
  if (code === 'hi') {
    return reason === 'REQUEST_LIMIT'
      ? `आज का निःशुल्क AI अनुरोध बजट पूरा हो गया है (${used}/${max})। आपकी जानकारी और चेकलिस्ट की चरण-दर-चरण सुविधा सामान्य रूप से जारी रहेगी।`
      : `आज का निःशुल्क AI टोकन बजट पूरा हो गया है (${used}/${max})। आपकी जानकारी और चेकलिस्ट की चरण-दर-चरण सुविधा सामान्य रूप से जारी रहेगी।`;
  }
  if (code === 'pa') {
    return reason === 'REQUEST_LIMIT'
      ? `ਅੱਜ ਦਾ ਮੁਫ਼ਤ AI ਬੇਨਤੀ ਬਜਟ ਪੂਰਾ ਹੋ ਗਿਆ ਹੈ (${used}/${max})। ਤੁਹਾਡੇ ਵੇਰਵੇ ਅਤੇ ਚੈੱਕਲਿਸਟ ਦੀ ਸੁਵਿਧਾ ਜਾਰੀ ਰਹੇਗੀ।`
      : `ਅੱਜ ਦਾ ਮੁਫ਼ਤ AI ਟੋਕਨ ਬਜਟ ਪੂਰਾ ਹੋ ਗਿਆ ਹੈ (${used}/${max})। ਤੁਹਾਡੇ ਵੇਰਵੇ ਅਤੇ ਚੈੱਕਲਿਸਟ ਦੀ ਸੁਵਿਧਾ ਜਾਰੀ ਰਹੇਗੀ।`;
  }
  return reason === 'REQUEST_LIMIT'
    ? `Daily free-tier AI request budget reached (${used}/${max}). Guided intake, document checklist, and source citations continue normally.`
    : `Daily free-tier AI token budget reached (${used}/${max}). Guided intake, document checklist, and source citations continue normally.`;
}

function getOrInitMemoryRow(
  utcDay: string,
  provider: AiProviderName,
  accountScope: string,
  model: string,
): MemoryLedgerRow {
  const key = rowKey(utcDay, provider, accountScope, model);
  let existing = memoryRows.get(key);
  if (!existing) {
    existing = {
      usageDateUtc: utcDay,
      provider,
      accountScope,
      model,
      requestCount: 0,
      reservedTokens: 0,
      actualInputTokens: 0,
      actualOutputTokens: 0,
      totalConsumedTokens: 0,
      failedRequestCount: 0,
      missingUsageCount: 0,
      deterministicSkips: 0,
      knowledgeCacheHits: 0,
      updatedAt: new Date(),
    };
    memoryRows.set(key, existing);
  }
  return existing;
}

function aggregateRows(params: {
  utcDay: string;
  provider: AiProviderName;
  accountScope: string;
  persistenceMode: 'POSTGRESQL' | 'MEMORY';
  maxDailyRequests: number;
  maxDailyTokens: number;
  rows: Array<{
    model: string;
    requestCount: number;
    reservedTokens: number;
    actualInputTokens: number;
    actualOutputTokens: number;
    totalConsumedTokens: number;
    failedRequestCount: number;
    missingUsageCount: number;
    deterministicSkips: number;
    knowledgeCacheHits: number;
  }>;
}): AiBudgetStatusSnapshot {
  let requestsUsed = 0;
  let reservedTokens = 0;
  let actualInputTokens = 0;
  let actualOutputTokens = 0;
  let tokensUsed = 0;
  let failedRequests = 0;
  let missingUsageCount = 0;
  let deterministicSkips = 0;
  let knowledgeCacheHits = 0;

  const byModel: AiModelUsageBreakdown[] = params.rows.map((r) => {
    requestsUsed += r.requestCount;
    reservedTokens += r.reservedTokens;
    actualInputTokens += r.actualInputTokens;
    actualOutputTokens += r.actualOutputTokens;
    tokensUsed += r.totalConsumedTokens;
    failedRequests += r.failedRequestCount;
    missingUsageCount += r.missingUsageCount;
    deterministicSkips += r.deterministicSkips;
    knowledgeCacheHits += r.knowledgeCacheHits;

    const allMissing = r.requestCount > 0 && r.missingUsageCount >= r.requestCount && r.totalConsumedTokens === 0;
    return {
      model: r.model,
      requestCount: r.requestCount,
      reservedTokens: r.reservedTokens,
      actualInputTokens: allMissing ? null : r.actualInputTokens,
      actualOutputTokens: allMissing ? null : r.actualOutputTokens,
      totalConsumedTokens: r.totalConsumedTokens,
      failedRequestCount: r.failedRequestCount,
      missingUsageCount: r.missingUsageCount,
      deterministicSkips: r.deterministicSkips,
      knowledgeCacheHits: r.knowledgeCacheHits,
    };
  });

  const effectiveTokensCommitted = tokensUsed + reservedTokens;
  return {
    utcDay: params.utcDay,
    provider: params.provider,
    accountScope: params.accountScope,
    persistenceMode: params.persistenceMode,
    requestsUsed,
    maxDailyRequests: params.maxDailyRequests,
    reservedTokens,
    actualInputTokens,
    actualOutputTokens,
    tokensUsed,
    effectiveTokensCommitted,
    maxDailyTokens: params.maxDailyTokens,
    failedRequests,
    missingUsageCount,
    deterministicSkips,
    knowledgeCacheHits,
    withinBudget: requestsUsed < params.maxDailyRequests && effectiveTokensCommitted < params.maxDailyTokens,
    byModel,
  };
}

class AiUsageLedgerService {
  private useMemoryOnly = false;

  setMemoryOnlyForTests(flag: boolean) {
    this.useMemoryOnly = flag;
  }

  resetMemoryForTests() {
    memoryRows.clear();
  }

  private shouldUseDb(): boolean {
    return !this.useMemoryOnly && isDatabaseConfigured();
  }

  async reserve(params: {
    provider: AiProviderName;
    accountScope: string;
    model: string;
    estimatedTokens: number;
    maxDailyRequests: number;
    maxDailyTokens: number;
    language?: string;
    now?: Date;
  }): Promise<ReserveBudgetResult | ReserveBudgetFailure> {
    const utcDay = getCurrentUtcDay(params.now);
    const estTokens = Math.max(0, Math.floor(params.estimatedTokens));

    if (!this.shouldUseDb()) {
      const matching = Array.from(memoryRows.values()).filter(
        (r) =>
          r.usageDateUtc === utcDay &&
          r.provider === params.provider &&
          r.accountScope === params.accountScope,
      );
      const snapshot = aggregateRows({
        utcDay,
        provider: params.provider,
        accountScope: params.accountScope,
        persistenceMode: 'MEMORY',
        maxDailyRequests: params.maxDailyRequests,
        maxDailyTokens: params.maxDailyTokens,
        rows: matching,
      });

      if (snapshot.requestsUsed + 1 > params.maxDailyRequests) {
        return {
          ok: false,
          reason: 'REQUEST_LIMIT',
          message: buildBudgetExhaustedMessage(
            'REQUEST_LIMIT',
            snapshot.requestsUsed,
            params.maxDailyRequests,
            params.language,
          ),
          status: snapshot,
        };
      }
      if (snapshot.effectiveTokensCommitted + estTokens > params.maxDailyTokens) {
        return {
          ok: false,
          reason: 'TOKEN_LIMIT',
          message: buildBudgetExhaustedMessage(
            'TOKEN_LIMIT',
            snapshot.effectiveTokensCommitted,
            params.maxDailyTokens,
            params.language,
          ),
          status: snapshot,
        };
      }

      const row = getOrInitMemoryRow(utcDay, params.provider, params.accountScope, params.model);
      row.requestCount += 1;
      row.reservedTokens += estTokens;
      row.updatedAt = new Date();

      return {
        ok: true,
        reservation: {
          usageDateUtc: utcDay,
          provider: params.provider,
          accountScope: params.accountScope,
          model: params.model,
          estimatedTokens: estTokens,
          storageMode: 'MEMORY',
        },
      };
    }

    const lockKey = `ai_usage:${utcDay}:${params.provider}:${params.accountScope}`;
    return db.transaction(async (tx) => {
      // Transaction-scoped advisory lock guarantees atomic cross-model budget enforcement
      // even under simultaneous concurrent requests from multiple Node workers.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);

      const rows = await tx
        .select()
        .from(serviceAiUsageLedger)
        .where(
          and(
            eq(serviceAiUsageLedger.usageDateUtc, utcDay),
            eq(serviceAiUsageLedger.provider, params.provider),
            eq(serviceAiUsageLedger.accountScope, params.accountScope),
          ),
        );

      const snapshot = aggregateRows({
        utcDay,
        provider: params.provider,
        accountScope: params.accountScope,
        persistenceMode: 'POSTGRESQL',
        maxDailyRequests: params.maxDailyRequests,
        maxDailyTokens: params.maxDailyTokens,
        rows,
      });

      if (snapshot.requestsUsed + 1 > params.maxDailyRequests) {
        return {
          ok: false as const,
          reason: 'REQUEST_LIMIT' as const,
          message: buildBudgetExhaustedMessage(
            'REQUEST_LIMIT',
            snapshot.requestsUsed,
            params.maxDailyRequests,
            params.language,
          ),
          status: snapshot,
        };
      }

      if (snapshot.effectiveTokensCommitted + estTokens > params.maxDailyTokens) {
        return {
          ok: false as const,
          reason: 'TOKEN_LIMIT' as const,
          message: buildBudgetExhaustedMessage(
            'TOKEN_LIMIT',
            snapshot.effectiveTokensCommitted,
            params.maxDailyTokens,
            params.language,
          ),
          status: snapshot,
        };
      }

      await tx
        .insert(serviceAiUsageLedger)
        .values({
          usageDateUtc: utcDay,
          provider: params.provider,
          accountScope: params.accountScope,
          model: params.model,
          requestCount: 1,
          reservedTokens: estTokens,
          actualInputTokens: 0,
          actualOutputTokens: 0,
          totalConsumedTokens: 0,
          failedRequestCount: 0,
          missingUsageCount: 0,
          deterministicSkips: 0,
          knowledgeCacheHits: 0,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [
            serviceAiUsageLedger.usageDateUtc,
            serviceAiUsageLedger.provider,
            serviceAiUsageLedger.accountScope,
            serviceAiUsageLedger.model,
          ],
          set: {
            requestCount: sql`${serviceAiUsageLedger.requestCount} + 1`,
            reservedTokens: sql`${serviceAiUsageLedger.reservedTokens} + ${estTokens}`,
            updatedAt: new Date(),
          },
        });

      return {
        ok: true as const,
        reservation: {
          usageDateUtc: utcDay,
          provider: params.provider,
          accountScope: params.accountScope,
          model: params.model,
          estimatedTokens: estTokens,
          storageMode: 'POSTGRESQL' as const,
        },
      };
    });
  }

  /**
   * Reconciles a prior reservation with actual provider usage metadata.
   * Never fabricates actual input/output tokens when the provider omits usage metadata:
   * instead increments missingUsageCount and preserves the conservative reservation
   * so daily token limits remain safe.
   */
  async reconcile(
    reservation: AiBudgetReservation,
    outcome: {
      succeeded: boolean;
      inputTokens: number | null;
      outputTokens: number | null;
      releaseReservationOnFailure?: boolean;
    },
  ): Promise<void> {
    const hasInput = typeof outcome.inputTokens === 'number' && Number.isFinite(outcome.inputTokens) && outcome.inputTokens >= 0;
    const hasOutput = typeof outcome.outputTokens === 'number' && Number.isFinite(outcome.outputTokens) && outcome.outputTokens >= 0;
    const hasReportedUsage = hasInput || hasOutput;
    const inTok = hasInput ? Math.floor(outcome.inputTokens as number) : 0;
    const outTok = hasOutput ? Math.floor(outcome.outputTokens as number) : 0;
    const totalActual = inTok + outTok;

    const failedDelta = outcome.succeeded ? 0 : 1;
    const missingUsageDelta = !hasReportedUsage && (outcome.succeeded || !outcome.releaseReservationOnFailure) ? 1 : 0;
    const releaseAmount =
      hasReportedUsage || (!outcome.succeeded && outcome.releaseReservationOnFailure)
        ? reservation.estimatedTokens
        : 0;

    if (reservation.storageMode === 'MEMORY' || !this.shouldUseDb()) {
      const row = getOrInitMemoryRow(
        reservation.usageDateUtc,
        reservation.provider,
        reservation.accountScope,
        reservation.model,
      );
      row.reservedTokens = Math.max(0, row.reservedTokens - releaseAmount);
      row.actualInputTokens += inTok;
      row.actualOutputTokens += outTok;
      row.totalConsumedTokens += totalActual;
      row.failedRequestCount += failedDelta;
      row.missingUsageCount += missingUsageDelta;
      row.updatedAt = new Date();
      return;
    }

    const lockKey = `ai_usage:${reservation.usageDateUtc}:${reservation.provider}:${reservation.accountScope}`;
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);
      await tx
        .update(serviceAiUsageLedger)
        .set({
          reservedTokens: sql`GREATEST(0, ${serviceAiUsageLedger.reservedTokens} - ${releaseAmount})`,
          actualInputTokens: sql`${serviceAiUsageLedger.actualInputTokens} + ${inTok}`,
          actualOutputTokens: sql`${serviceAiUsageLedger.actualOutputTokens} + ${outTok}`,
          totalConsumedTokens: sql`${serviceAiUsageLedger.totalConsumedTokens} + ${totalActual}`,
          failedRequestCount: sql`${serviceAiUsageLedger.failedRequestCount} + ${failedDelta}`,
          missingUsageCount: sql`${serviceAiUsageLedger.missingUsageCount} + ${missingUsageDelta}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(serviceAiUsageLedger.usageDateUtc, reservation.usageDateUtc),
            eq(serviceAiUsageLedger.provider, reservation.provider),
            eq(serviceAiUsageLedger.accountScope, reservation.accountScope),
            eq(serviceAiUsageLedger.model, reservation.model),
          ),
        );
    });
  }

  async recordDeterministicSkip(params: {
    provider: AiProviderName;
    accountScope: string;
    model?: string;
    now?: Date;
  }): Promise<void> {
    const utcDay = getCurrentUtcDay(params.now);
    const model = params.model || 'deterministic_local';
    if (!this.shouldUseDb()) {
      const row = getOrInitMemoryRow(utcDay, params.provider, params.accountScope, model);
      row.deterministicSkips += 1;
      row.updatedAt = new Date();
      return;
    }

    await db
      .insert(serviceAiUsageLedger)
      .values({
        usageDateUtc: utcDay,
        provider: params.provider,
        accountScope: params.accountScope,
        model,
        deterministicSkips: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          serviceAiUsageLedger.usageDateUtc,
          serviceAiUsageLedger.provider,
          serviceAiUsageLedger.accountScope,
          serviceAiUsageLedger.model,
        ],
        set: {
          deterministicSkips: sql`${serviceAiUsageLedger.deterministicSkips} + 1`,
          updatedAt: new Date(),
        },
      });
  }

  async recordKnowledgeCacheHit(params: {
    provider: AiProviderName;
    accountScope: string;
    model?: string;
    now?: Date;
  }): Promise<void> {
    const utcDay = getCurrentUtcDay(params.now);
    const model = params.model || 'knowledge_cache';
    if (!this.shouldUseDb()) {
      const row = getOrInitMemoryRow(utcDay, params.provider, params.accountScope, model);
      row.knowledgeCacheHits += 1;
      row.updatedAt = new Date();
      return;
    }

    await db
      .insert(serviceAiUsageLedger)
      .values({
        usageDateUtc: utcDay,
        provider: params.provider,
        accountScope: params.accountScope,
        model,
        knowledgeCacheHits: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          serviceAiUsageLedger.usageDateUtc,
          serviceAiUsageLedger.provider,
          serviceAiUsageLedger.accountScope,
          serviceAiUsageLedger.model,
        ],
        set: {
          knowledgeCacheHits: sql`${serviceAiUsageLedger.knowledgeCacheHits} + 1`,
          updatedAt: new Date(),
        },
      });
  }

  async getStatus(params: {
    provider: AiProviderName;
    accountScope: string;
    maxDailyRequests: number;
    maxDailyTokens: number;
    now?: Date;
  }): Promise<AiBudgetStatusSnapshot> {
    const utcDay = getCurrentUtcDay(params.now);
    if (!this.shouldUseDb()) {
      const matching = Array.from(memoryRows.values()).filter(
        (r) =>
          r.usageDateUtc === utcDay &&
          r.provider === params.provider &&
          r.accountScope === params.accountScope,
      );
      return aggregateRows({
        utcDay,
        provider: params.provider,
        accountScope: params.accountScope,
        persistenceMode: 'MEMORY',
        maxDailyRequests: params.maxDailyRequests,
        maxDailyTokens: params.maxDailyTokens,
        rows: matching,
      });
    }

    const rows = await db
      .select()
      .from(serviceAiUsageLedger)
      .where(
        and(
          eq(serviceAiUsageLedger.usageDateUtc, utcDay),
          eq(serviceAiUsageLedger.provider, params.provider),
          eq(serviceAiUsageLedger.accountScope, params.accountScope),
        ),
      );

    return aggregateRows({
      utcDay,
      provider: params.provider,
      accountScope: params.accountScope,
      persistenceMode: 'POSTGRESQL',
      maxDailyRequests: params.maxDailyRequests,
      maxDailyTokens: params.maxDailyTokens,
      rows,
    });
  }
}

export const aiUsageLedgerService = new AiUsageLedgerService();
