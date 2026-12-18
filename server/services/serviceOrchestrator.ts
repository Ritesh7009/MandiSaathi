import crypto from 'node:crypto';
import { and, desc, eq, lte } from 'drizzle-orm';
import { db, isDatabaseConfigured } from '../../src/db/index.ts';
import {
  serviceAuditEvents,
  serviceCaseFiles,
  serviceEscalations,
  serviceIdempotencyKeys,
  serviceSessionTurns,
  serviceSessions,
} from '../../src/db/schema.ts';
import { ENV } from '../config/env.ts';
import {
  GeminiNavigatorClient,
  type GeminiErrorCode,
  geminiNavigatorClient,
} from '../integrations/geminiClient.ts';
import { isGnaniConfigured, synthesizeWithGnani, transcribeWithGnani } from '../integrations/gnaniClient.ts';
import type {
  ClaimVerification,
  CollectedFactEntry,
  IntakeSlotConfig,
  JourneyConfig,
  PackScope,
  SourceCitation,
  WorkflowStage,
} from '../types/serviceTypes.ts';
import { buildCaseFilePayload, generateCaseReference, type CaseFileStructuredPayload } from './caseFileGenerator.ts';
import { buildHonestReadinessSummary, type HonestReadinessSummary } from './checklistGenerator.ts';
import { buildInsufficientEvidenceReply, verifyClaimsAgainstPassages } from './claimVerificationService.ts';
import { buildCitizenReadyReferral, type CitizenReferralSummary } from './escalationService.ts';
import { journeyRegistryService } from './journeyRegistryService.ts';
import { knowledgeIngestionService } from './knowledgeIngestionService.ts';
import { knowledgeRetrievalService } from './knowledgeRetrievalService.ts';
import { redactSensitiveCitizenText } from './piiRedactor.ts';
import {
  evaluateRequirements,
  getMissingRequiredSlots,
  type FactsMap,
} from './requirementEvaluator.ts';
import {
  createSessionCredential,
  verifyServiceSessionCredential,
} from './serviceSessionAuth.ts';
import { computeDeterministicWorkflowTransition } from './workflowStateMachine.ts';

export interface ServiceTurnView {
  turnNumber: number;
  inputMode: string;
  redactedUserText: string;
  providerConfidence: number | null;
  confirmedAt: string | null;
  stageBefore: WorkflowStage;
  stageAfter: WorkflowStage;
  assistantMessage: string;
  claimVerifications: ClaimVerification[];
  citations: SourceCitation[];
  latencyMs: number;
  createdAt: string;
}

export interface ServiceSessionSnapshot {
  sessionPublicId: string;
  journeyCode: string;
  journeyVersion: string;
  knowledgePackId: number;
  knowledgePackVersion: string;
  ruleVersion: string;
  sourceDocVersions: Array<{ sourceId: string; version: string; documentTitle: string }>;
  packScope: PackScope;
  disclaimer: string;
  disclaimerHi: string;
  language: string;
  currentStage: WorkflowStage;
  selectedPathwayCode: string | null;
  version: number;
  collectedFacts: FactsMap;
  readinessSummary: HonestReadinessSummary;
  nextPromptSlot: IntakeSlotConfig | null;
  uncertaintyFlag: boolean;
  uncertaintyReason: string | null;
  turnCount: number;
  turns: ServiceTurnView[];
  latestCaseFileRef: string | null;
  latestEscalationRef: string | null;
  expiresAt: string;
  revokedAt: string | null;
  retentionExpiresAt: string;
  createdAt: string;
  updatedAt: string;
}

interface InternalSessionRecord {
  id: number;
  sessionPublicId: string;
  credentialHash: string;
  userUid: string | null;
  journeyCode: string;
  journeyVersion: string;
  knowledgePackId: number;
  knowledgePackVersion: string;
  ruleVersion: string;
  sourceDocVersionsJson: Array<{ sourceId: string; version: string; documentTitle: string }>;
  packScope: PackScope;
  language: string;
  currentStage: WorkflowStage;
  selectedPathwayCode: string | null;
  version: number;
  collectedFactsJson: FactsMap;
  requirementAssessmentJson: Record<string, unknown>;
  checklistJson: Array<Record<string, unknown>>;
  uncertaintyFlag: boolean;
  uncertaintyReason: string | null;
  pendingConfirmationJson: Record<string, unknown> | null;
  turnCount: number;
  expiresAt: Date;
  revokedAt: Date | null;
  retentionExpiresAt: Date;
  lastActivityAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

interface InternalCaseFileRecord {
  id: number;
  caseReference: string;
  sessionId: number;
  journeyCode: string;
  journeyVersion: string;
  knowledgePackVersion: string;
  credentialHash: string;
  userUid: string | null;
  readinessStatus: string;
  disclaimerText: string;
  structuredPayloadJson: CaseFileStructuredPayload;
  retentionExpiresAt: Date;
  generatedAt: Date;
  updatedAt: Date;
}

// Isolated memory store used when DB is unconfigured (Vitest / local memory mode)
const memSessions = new Map<string, InternalSessionRecord>();
const memTurns = new Map<number, ServiceTurnView[]>();
const memCases = new Map<string, InternalCaseFileRecord>();
const memEscalations = new Map<string, CitizenReferralSummary & { sessionId: number; caseFileId: number | null }>();
const memIdempotency = new Map<string, { requestHash: string; status: number; body: Record<string, unknown>; expiresAt: number }>();
const memAudits: Array<{ sessionId: number | null; eventType: string; actorType: string; detailsJson: Record<string, unknown>; createdAt: Date }> = [];
let nextMemSessionId = 1;
let nextMemCaseId = 1;

export function resetMemoryServiceSessionsForTests() {
  memSessions.clear();
  memTurns.clear();
  memCases.clear();
  memEscalations.clear();
  memIdempotency.clear();
  memAudits.length = 0;
  nextMemSessionId = 1;
  nextMemCaseId = 1;
}

function generateSessionPublicId(): string {
  const year = new Date().getFullYear();
  return `SRV-${year}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function hashRequestBody(body: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(body ?? {})).digest('hex');
}

function normalizeSlotValue(
  slot: IntakeSlotConfig,
  rawValue: unknown,
): { ok: true; value: string | number | boolean } | { ok: false; error: string } {
  if (rawValue === null || rawValue === undefined) {
    return { ok: false, error: `Empty value for ${slot.slotKey}` };
  }

  if (slot.valueType === 'boolean') {
    if (typeof rawValue === 'boolean') return { ok: true, value: rawValue };
    const lower = String(rawValue).trim().toLowerCase();
    if (['true', 'yes', 'haan', 'ha', 'हाँ', 'ਹਾਂ', 'ready', '1'].includes(lower)) {
      return { ok: true, value: true };
    }
    if (['false', 'no', 'nahi', 'नहीं', 'ਨਹੀਂ', '0'].includes(lower)) {
      return { ok: true, value: false };
    }
    return { ok: false, error: `${slot.slotKey} expects a yes/no boolean.` };
  }

  if (slot.valueType === 'enum') {
    const upper = String(rawValue).trim().toUpperCase();
    const matched = slot.enumValues?.find((v) => v.toUpperCase() === upper);
    if (matched) return { ok: true, value: matched };
    if (slot.slotKey === 'cultivatorType') {
      if (/(owner|own|khud|स्वयं|ਆਪਣੀ|apni|title)/i.test(upper)) return { ok: true, value: 'OWNER' };
      if (/(tenant|lease|theka|batai|किरा|ਠੇਕ)/i.test(upper)) return { ok: true, value: 'TENANT_LEASE' };
    }
    return {
      ok: false,
      error: `${slot.slotKey} must be one of: ${(slot.enumValues || []).join(', ')}`,
    };
  }

  if (slot.valueType === 'number') {
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return { ok: false, error: `${slot.slotKey} must be a valid number.` };
    return { ok: true, value: num };
  }

  const scrubbed = redactSensitiveCitizenText(String(rawValue)).redactedText.slice(0, 120);
  if (!scrubbed) return { ok: false, error: `${slot.slotKey} text cannot be empty.` };
  return { ok: true, value: scrubbed };
}

function buildLocalizedSlotPrompt(slot: IntakeSlotConfig | null, lang: string, readiness: HonestReadinessSummary): string {
  const short = lang.slice(0, 2).toLowerCase();
  if (slot) {
    if (short === 'hi') return slot.promptHi;
    if (short === 'pa' && slot.promptPa) return slot.promptPa;
    return slot.promptEn;
  }

  if (readiness.readinessStatus === 'SELF_REPORTED_READY_FOR_SUBMISSION') {
    if (short === 'hi') {
      return 'आपके द्वारा बताए गए सभी मुख्य विवरण प्राप्त हो गए हैं। कृपया ऊपर सूची की जांच कर "पुष्टि करें और केस फाइल बनाएं" दबाएं।';
    }
    if (short === 'pa') {
      return 'ਤੁਹਾਡੇ ਵੱਲੋਂ ਦੱਸੇ ਗਏ ਸਾਰੇ ਮੁੱਖ ਵੇਰਵੇ ਪ੍ਰਾਪਤ ਹੋ ਗਏ ਹਨ। ਕਿਰਪਾ ਕਰਕੇ ਸੂਚੀ ਦੀ ਜਾਂਚ ਕਰਕੇ ਕੇਸ ਫ਼ਾਈਲ ਬਣਾਓ।';
    }
    return 'All required intake facts have been recorded. Please review your self-reported checklist above and click Confirm to generate your Service-Readiness Case File.';
  }

  if (short === 'hi') {
    return 'आवश्यक जानकारी प्राप्त हुई, लेकिन कुछ दस्तावेज़ अभी अनुपलब्ध या स्पष्टीकरण हेतु बाकी हैं। आप उन्हें बदल सकते हैं या अभी तैयारी केस फाइल बना सकते हैं।';
  }
  return 'All questions are answered, though some checklist items remain MISSING or require clarification. You may update facts above or generate your Case File with current missing-item guidance.';
}

export class ServiceOrchestrator {
  constructor(private readonly gemini: GeminiNavigatorClient = geminiNavigatorClient) {}

  private async logAudit(sessionId: number | null, eventType: string, actorType: 'CITIZEN' | 'SYSTEM' | 'ADMIN', details: Record<string, unknown>) {
    const retentionExpiresAt = new Date(Date.now() + ENV.SERVICE_AUDIT_RETENTION_DAYS * 86400 * 1000);
    if (!isDatabaseConfigured()) {
      memAudits.push({ sessionId, eventType, actorType, detailsJson: details, createdAt: new Date() });
      return;
    }
    await db.insert(serviceAuditEvents).values({
      sessionId,
      eventType,
      actorType,
      detailsJson: details,
      retentionExpiresAt,
    });
  }

  private async getJourneyForSession(session: InternalSessionRecord): Promise<JourneyConfig> {
    const found = await journeyRegistryService.getJourneyByCodeAndVersion(
      session.journeyCode,
      session.journeyVersion,
    );
    if (!found) {
      throw new Error(`Pinned journey ${session.journeyCode}@${session.journeyVersion} is unavailable.`);
    }
    return found.configJson;
  }

  private async getTurnsForSession(sessionId: number): Promise<ServiceTurnView[]> {
    if (!isDatabaseConfigured()) {
      return [...(memTurns.get(sessionId) || [])];
    }
    const rows = await db
      .select()
      .from(serviceSessionTurns)
      .where(eq(serviceSessionTurns.sessionId, sessionId))
      .orderBy(serviceSessionTurns.turnNumber);

    return rows.map((r) => ({
      turnNumber: r.turnNumber,
      inputMode: r.inputMode,
      redactedUserText: r.redactedUserText,
      providerConfidence: r.providerConfidence,
      confirmedAt: r.confirmedAt ? r.confirmedAt.toISOString() : null,
      stageBefore: r.stageBefore as WorkflowStage,
      stageAfter: r.stageAfter as WorkflowStage,
      assistantMessage: r.assistantMessage,
      claimVerifications: (r.claimVerificationsJson || []) as unknown as ClaimVerification[],
      citations: (r.citationsJson || []) as unknown as SourceCitation[],
      latencyMs: r.latencyMs,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  private async getLatestCaseAndEscalationRefs(sessionId: number): Promise<{
    latestCaseFileRef: string | null;
    latestEscalationRef: string | null;
  }> {
    if (!isDatabaseConfigured()) {
      let latestCaseFileRef: string | null = null;
      for (const c of memCases.values()) {
        if (c.sessionId === sessionId) latestCaseFileRef = c.caseReference;
      }
      let latestEscalationRef: string | null = null;
      for (const e of memEscalations.values()) {
        if (e.sessionId === sessionId) latestEscalationRef = e.escalationRef;
      }
      return { latestCaseFileRef, latestEscalationRef };
    }

    const [latestCase] = await db
      .select({ caseReference: serviceCaseFiles.caseReference })
      .from(serviceCaseFiles)
      .where(eq(serviceCaseFiles.sessionId, sessionId))
      .orderBy(desc(serviceCaseFiles.generatedAt))
      .limit(1);

    const [latestEsc] = await db
      .select({ escalationRef: serviceEscalations.escalationRef })
      .from(serviceEscalations)
      .where(eq(serviceEscalations.sessionId, sessionId))
      .orderBy(desc(serviceEscalations.createdAt))
      .limit(1);

    return {
      latestCaseFileRef: latestCase?.caseReference || null,
      latestEscalationRef: latestEsc?.escalationRef || null,
    };
  }

  async buildSnapshot(session: InternalSessionRecord): Promise<ServiceSessionSnapshot> {
    const journey = await this.getJourneyForSession(session);
    const rules = evaluateRequirements(journey, session.collectedFactsJson, session.selectedPathwayCode);
    const readinessSummary = buildHonestReadinessSummary({
      config: journey,
      facts: session.collectedFactsJson,
      rules,
      uncertaintyFlag: session.uncertaintyFlag,
      isEscalated: session.currentStage === 'ESCALATED',
    });
    const missingSlots = getMissingRequiredSlots(journey, session.collectedFactsJson);
    const turns = await this.getTurnsForSession(session.id);
    const refs = await this.getLatestCaseAndEscalationRefs(session.id);

    return {
      sessionPublicId: session.sessionPublicId,
      journeyCode: session.journeyCode,
      journeyVersion: session.journeyVersion,
      knowledgePackId: session.knowledgePackId,
      knowledgePackVersion: session.knowledgePackVersion,
      ruleVersion: session.ruleVersion,
      sourceDocVersions: session.sourceDocVersionsJson,
      packScope: session.packScope,
      disclaimer: journey.disclaimerEn,
      disclaimerHi: journey.disclaimerHi,
      language: session.language,
      currentStage: session.currentStage,
      selectedPathwayCode: session.selectedPathwayCode,
      version: session.version,
      collectedFacts: session.collectedFactsJson,
      readinessSummary,
      nextPromptSlot: missingSlots[0] || null,
      uncertaintyFlag: session.uncertaintyFlag,
      uncertaintyReason: session.uncertaintyReason,
      turnCount: session.turnCount,
      turns,
      latestCaseFileRef: refs.latestCaseFileRef,
      latestEscalationRef: refs.latestEscalationRef,
      expiresAt: session.expiresAt.toISOString(),
      revokedAt: session.revokedAt ? session.revokedAt.toISOString() : null,
      retentionExpiresAt: session.retentionExpiresAt.toISOString(),
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
    };
  }

  async createSession(input: {
    journeyCode?: string;
    language?: string;
    userUid?: string | null;
  }): Promise<
    | { ok: true; cookieValue: string; snapshot: ServiceSessionSnapshot }
    | { ok: false; status: number; code: string; message: string }
  > {
    const journeys = await journeyRegistryService.listAvailableJourneys({
      includeDevDemo: ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY,
    });

    const targetJourney = input.journeyCode
      ? journeys.find((j) => j.journeyCode === input.journeyCode)
      : journeys[0];

    if (!targetJourney) {
      return {
        ok: false,
        status: 404,
        code: 'NO_PUBLISHED_JOURNEY',
        message: 'No active published Citizen Service Journey is currently available.',
      };
    }

    const packBundle = await knowledgeIngestionService.getLatestPublishedPackForJourney(
      targetJourney.journeyCode,
    );
    if (!packBundle) {
      return {
        ok: false,
        status: 503,
        code: 'NO_PUBLISHED_KNOWLEDGE_PACK',
        message: `No approved knowledge pack is published for journey ${targetJourney.journeyCode}.`,
      };
    }

    const sessionPublicId = generateSessionPublicId();
    const { cookieValue, credentialHash } = createSessionCredential(sessionPublicId);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ENV.SERVICE_SESSION_TTL_HOURS * 3600 * 1000);
    const retentionExpiresAt = new Date(now.getTime() + ENV.SERVICE_SESSION_RETENTION_DAYS * 86400 * 1000);
    const docVersions = packBundle.documents.map((d) => ({
      sourceId: d.sourceId,
      version: d.version,
      documentTitle: d.documentTitle,
    }));

    const initialRules = evaluateRequirements(targetJourney.configJson, {}, null);
    const initialReadiness = buildHonestReadinessSummary({
      config: targetJourney.configJson,
      facts: {},
      rules: initialRules,
      uncertaintyFlag: false,
    });

    let sessionRecord: InternalSessionRecord;
    if (!isDatabaseConfigured()) {
      sessionRecord = {
        id: nextMemSessionId++,
        sessionPublicId,
        credentialHash,
        userUid: input.userUid ?? null,
        journeyCode: targetJourney.journeyCode,
        journeyVersion: targetJourney.version,
        knowledgePackId: packBundle.pack.id,
        knowledgePackVersion: packBundle.pack.packVersion,
        ruleVersion: targetJourney.ruleVersion,
        sourceDocVersionsJson: docVersions,
        packScope: targetJourney.packScope,
        language: (input.language || 'hi').slice(0, 5),
        currentStage: 'PATHWAY_SELECTION',
        selectedPathwayCode: null,
        version: 1,
        collectedFactsJson: {},
        requirementAssessmentJson: { rules: initialRules },
        checklistJson: initialReadiness.checklist as unknown as Array<Record<string, unknown>>,
        uncertaintyFlag: false,
        uncertaintyReason: null,
        pendingConfirmationJson: null,
        turnCount: 0,
        expiresAt,
        revokedAt: null,
        retentionExpiresAt,
        lastActivityAt: now,
        createdAt: now,
        updatedAt: now,
      };
      memSessions.set(sessionPublicId, sessionRecord);
      memTurns.set(sessionRecord.id, []);
    } else {
      const [inserted] = await db
        .insert(serviceSessions)
        .values({
          sessionPublicId,
          credentialHash,
          userUid: input.userUid ?? null,
          journeyCode: targetJourney.journeyCode,
          journeyVersion: targetJourney.version,
          knowledgePackId: packBundle.pack.id,
          knowledgePackVersion: packBundle.pack.packVersion,
          ruleVersion: targetJourney.ruleVersion,
          sourceDocVersionsJson: docVersions,
          packScope: targetJourney.packScope,
          language: (input.language || 'hi').slice(0, 5),
          currentStage: 'PATHWAY_SELECTION',
          version: 1,
          collectedFactsJson: {},
          requirementAssessmentJson: { rules: initialRules },
          checklistJson: initialReadiness.checklist as unknown as Array<Record<string, unknown>>,
          expiresAt,
          retentionExpiresAt,
        })
        .returning();

      sessionRecord = {
        ...inserted!,
        packScope: inserted!.packScope as PackScope,
        currentStage: inserted!.currentStage as WorkflowStage,
        collectedFactsJson: (inserted!.collectedFactsJson || {}) as FactsMap,
      };
    }

    await this.logAudit(sessionRecord.id, 'SESSION_CREATED', 'CITIZEN', {
      journeyCode: targetJourney.journeyCode,
      journeyVersion: targetJourney.version,
      knowledgePackVersion: packBundle.pack.packVersion,
    });

    return {
      ok: true,
      cookieValue,
      snapshot: await this.buildSnapshot(sessionRecord),
    };
  }

  private async loadAuthorizedSession(input: {
    sessionPublicId: string;
    presentedCookie: string;
    userUid?: string | null;
  }): Promise<
    | { ok: true; session: InternalSessionRecord }
    | { ok: false; status: number; code: string; message: string }
  > {
    let session: InternalSessionRecord | undefined;

    if (!isDatabaseConfigured()) {
      session = memSessions.get(input.sessionPublicId);
    } else {
      const [row] = await db
        .select()
        .from(serviceSessions)
        .where(eq(serviceSessions.sessionPublicId, input.sessionPublicId));
      if (row) {
        session = {
          ...row,
          packScope: row.packScope as PackScope,
          currentStage: row.currentStage as WorkflowStage,
          collectedFactsJson: (row.collectedFactsJson || {}) as FactsMap,
        };
      }
    }

    if (!session) {
      return { ok: false, status: 404, code: 'SESSION_NOT_FOUND', message: 'Service session not found.' };
    }

    const uidMatches = Boolean(input.userUid && session.userUid && input.userUid === session.userUid);
    const cookieMatches = verifyServiceSessionCredential(input.presentedCookie, session.credentialHash);

    if (!uidMatches && !cookieMatches) {
      return {
        ok: false,
        status: 403,
        code: 'SESSION_FORBIDDEN',
        message: 'You are not authorized to access this Citizen Service session.',
      };
    }

    if (session.revokedAt) {
      return {
        ok: false,
        status: 401,
        code: 'SESSION_REVOKED',
        message: 'This session credential has been revoked. Please start a new session.',
      };
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      return {
        ok: false,
        status: 401,
        code: 'SESSION_EXPIRED',
        message: 'This service session has expired. Please start a new session.',
      };
    }

    return { ok: true, session };
  }

  async getSessionSnapshot(input: {
    sessionPublicId: string;
    presentedCookie: string;
    userUid?: string | null;
  }): Promise<
    | { ok: true; snapshot: ServiceSessionSnapshot }
    | { ok: false; status: number; code: string; message: string }
  > {
    const auth = await this.loadAuthorizedSession(input);
    if (!auth.ok) return auth;
    return { ok: true, snapshot: await this.buildSnapshot(auth.session) };
  }

  async listUserSessions(userUid: string): Promise<ServiceSessionSnapshot[]> {
    const list: InternalSessionRecord[] = [];
    if (!isDatabaseConfigured()) {
      for (const s of memSessions.values()) {
        if (s.userUid === userUid && !s.revokedAt && s.expiresAt.getTime() > Date.now()) {
          list.push(s);
        }
      }
      list.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    } else {
      const rows = await db
        .select()
        .from(serviceSessions)
        .where(eq(serviceSessions.userUid, userUid))
        .orderBy(desc(serviceSessions.updatedAt))
        .limit(20);
      for (const row of rows) {
        if (!row.revokedAt && row.expiresAt.getTime() > Date.now()) {
          list.push({
            ...row,
            packScope: row.packScope as PackScope,
            currentStage: row.currentStage as WorkflowStage,
            collectedFactsJson: (row.collectedFactsJson || {}) as FactsMap,
          });
        }
      }
    }

    return Promise.all(list.map((s) => this.buildSnapshot(s)));
  }

  private async checkIdempotency(
    sessionId: number,
    idempotencyKey: string | undefined,
    endpoint: string,
    body: unknown,
  ): Promise<
    | { hit: false; requestHash: string }
    | { hit: true; conflict: true }
    | { hit: true; conflict: false; status: number; body: Record<string, unknown> }
  > {
    const reqHash = hashRequestBody(body);
    if (!idempotencyKey || idempotencyKey.trim().length < 6) {
      return { hit: false, requestHash: reqHash };
    }
    const cleanKey = idempotencyKey.trim().slice(0, 128);

    if (!isDatabaseConfigured()) {
      const cacheKey = `${sessionId}:${endpoint}:${cleanKey}`;
      const existing = memIdempotency.get(cacheKey);
      if (!existing || existing.expiresAt <= Date.now()) {
        return { hit: false, requestHash: reqHash };
      }
      if (existing.requestHash !== reqHash) {
        return { hit: true, conflict: true };
      }
      return { hit: true, conflict: false, status: existing.status, body: existing.body };
    }

    const [found] = await db
      .select()
      .from(serviceIdempotencyKeys)
      .where(
        and(
          eq(serviceIdempotencyKeys.sessionId, sessionId),
          eq(serviceIdempotencyKeys.idempotencyKey, cleanKey),
          eq(serviceIdempotencyKeys.endpoint, endpoint),
        ),
      );

    if (!found || found.expiresAt.getTime() <= Date.now()) {
      return { hit: false, requestHash: reqHash };
    }
    if (found.requestHash !== reqHash) {
      return { hit: true, conflict: true };
    }
    return {
      hit: true,
      conflict: false,
      status: found.responseStatus,
      body: found.responseBodyJson,
    };
  }

  private async saveIdempotency(
    sessionId: number,
    idempotencyKey: string | undefined,
    endpoint: string,
    requestHash: string,
    status: number,
    body: Record<string, unknown>,
  ) {
    if (!idempotencyKey || idempotencyKey.trim().length < 6) return;
    const cleanKey = idempotencyKey.trim().slice(0, 128);
    const expiresAt = new Date(Date.now() + 24 * 3600 * 1000);

    if (!isDatabaseConfigured()) {
      memIdempotency.set(`${sessionId}:${endpoint}:${cleanKey}`, {
        requestHash,
        status,
        body,
        expiresAt: expiresAt.getTime(),
      });
      return;
    }

    await db
      .insert(serviceIdempotencyKeys)
      .values({
        sessionId,
        idempotencyKey: cleanKey,
        endpoint,
        requestHash,
        responseStatus: status,
        responseBodyJson: body,
        expiresAt,
      })
      .onConflictDoNothing();
  }

  /**
   * Transient RAM-only STT transcription.
   * NEVER stores raw audio and NEVER commits facts automatically (no commitDirectly bypass).
   */
  async processVoiceDraft(input: {
    sessionPublicId: string;
    presentedCookie: string;
    userUid?: string | null;
    audioBuffer: Buffer;
    filename: string;
    mimeType: string;
    language?: string;
    abortSignal?: AbortSignal;
  }): Promise<
    | {
        ok: true;
        draft: {
          transcript: string;
          hadPiiRedactions: boolean;
          redactionCategories: string[];
          providerConfidence: number | null;
          detectedLanguage: string;
          sttLatencyMs: number;
          ambiguityDetected: boolean;
          ambiguityReason: string | null;
          requiresUserConfirmation: true;
          privacyNotice: string;
        };
      }
    | { ok: false; status: number; code: string; message: string }
  > {
    const auth = await this.loadAuthorizedSession(input);
    if (!auth.ok) return auth;

    if (!isGnaniConfigured()) {
      return {
        ok: false,
        status: 503,
        code: 'SPEECH_SERVICE_UNAVAILABLE',
        message: 'Speech transcription service (Gnani AI) is not configured on the server.',
      };
    }

    if (!input.audioBuffer || input.audioBuffer.length < 4000) {
      return {
        ok: false,
        status: 400,
        code: 'TOO_SHORT_OR_SILENT_AUDIO',
        message: 'Recording is too short or silent. Please hold the mic clearly for at least 1 second.',
      };
    }

    const stt = await transcribeWithGnani(
      input.audioBuffer,
      input.filename,
      input.mimeType,
      input.language || auth.session.language,
      input.abortSignal,
    );

    if (!stt.ok) {
      return {
        ok: false,
        status: stt.statusCode >= 400 ? stt.statusCode : 502,
        code: stt.errorCode || 'STT_FAILED',
        message: stt.errorMessage || 'Speech transcription failed.',
      };
    }

    const scrubbed = redactSensitiveCitizenText(stt.transcript);
    const wordCount = scrubbed.redactedText.split(/\s+/).filter(Boolean).length;
    const ambiguityDetected = wordCount < 1 || scrubbed.redactedText.length < 2;

    await this.logAudit(auth.session.id, 'VOICE_STT_TRANSIENT', 'CITIZEN', {
      sttLatencyMs: stt.sttLatencyMs,
      hadPiiRedactions: scrubbed.hadRedactions,
      providerConfidenceSupplied: stt.providerConfidence !== null,
      rawAudioRetained: false,
    });

    return {
      ok: true,
      draft: {
        transcript: scrubbed.redactedText,
        hadPiiRedactions: scrubbed.hadRedactions,
        redactionCategories: scrubbed.redactions.map((r) => r.category),
        providerConfidence: stt.providerConfidence,
        detectedLanguage: stt.detectedLanguage,
        sttLatencyMs: stt.sttLatencyMs,
        ambiguityDetected,
        ambiguityReason: ambiguityDetected ? 'Very short or unclear utterance detected.' : null,
        requiresUserConfirmation: true,
        privacyNotice:
          'Speech audio was processed transiently via Gnani AI STT and was NOT stored on disk or database. Confirm or edit the text below before submitting.',
      },
    };
  }

  async processConfirmedMessage(input: {
    sessionPublicId: string;
    presentedCookie: string;
    userUid?: string | null;
    text: string;
    language?: string;
    expectedVersion?: number;
    idempotencyKey?: string;
    confirmedByUser: boolean;
    providerConfidence?: number | null;
    generateTts?: boolean;
  }): Promise<
    | {
        ok: true;
        status: number;
        body: {
          snapshot: ServiceSessionSnapshot;
          assistantReply: string;
          audioBase64: string | null;
          citations: SourceCitation[];
          claimVerifications: ClaimVerification[];
          redactionWarning: string | null;
          uncertaintyFlag: boolean;
          replayedFromIdempotency: boolean;
        };
      }
    | { ok: false; status: number; code: string; message: string; snapshot?: ServiceSessionSnapshot }
  > {
    const started = Date.now();
    const auth = await this.loadAuthorizedSession(input);
    if (!auth.ok) return auth;
    const session = auth.session;

    const idem = await this.checkIdempotency(session.id, input.idempotencyKey, 'POST:/turns/message', {
      text: input.text,
      language: input.language,
      expectedVersion: input.expectedVersion,
      confirmedByUser: input.confirmedByUser,
    });
    if (idem.hit && idem.conflict) {
      return {
        ok: false,
        status: 409,
        code: 'IDEMPOTENCY_CONFLICT',
        message: 'Idempotency-Key reused with different request payload.',
      };
    }
    if (idem.hit && !idem.conflict) {
      return {
        ok: true,
        status: idem.status,
        body: {
          ...(idem.body as unknown as {
            snapshot: ServiceSessionSnapshot;
            assistantReply: string;
            audioBase64: string | null;
            citations: SourceCitation[];
            claimVerifications: ClaimVerification[];
            redactionWarning: string | null;
            uncertaintyFlag: boolean;
          }),
          replayedFromIdempotency: true,
        },
      };
    }

    if (input.expectedVersion !== undefined && input.expectedVersion !== session.version) {
      return {
        ok: false,
        status: 409,
        code: 'VERSION_CONFLICT',
        message: `Session state was modified concurrently (expected v${input.expectedVersion}, actual v${session.version}).`,
        snapshot: await this.buildSnapshot(session),
      };
    }

    const journey = await this.getJourneyForSession(session);
    const activeLang = (input.language || session.language || 'hi').slice(0, 5);
    const scrubbed = redactSensitiveCitizenText(input.text);
    const redactionWarning = scrubbed.hadRedactions
      ? 'Sensitive digits (Aadhaar/bank/phone/IFSC patterns) were redacted automatically before processing.'
      : null;

    if (!scrubbed.redactedText) {
      return {
        ok: false,
        status: 400,
        code: 'EMPTY_MESSAGE',
        message: 'Confirmed message text cannot be empty.',
      };
    }

    const currentMissing = getMissingRequiredSlots(journey, session.collectedFactsJson);
    const nluRes = await this.gemini.extractCitizenTurn({
      redactedUserText: scrubbed.redactedText,
      language: activeLang,
      journey,
      missingSlotKeys: currentMissing.map((s) => s.slotKey),
      expectedNextSlot: currentMissing[0] || null,
    });

    if (!nluRes.ok) {
      const statusMap: Record<GeminiErrorCode, number> = {
        AI_UNCONFIGURED: 503,
        AI_MODEL_NOT_CONFIGURED: 503,
        AI_QUOTA_EXCEEDED: 429,
        AI_TIMEOUT: 504,
        AI_MODEL_UNAVAILABLE: 503,
        AI_MALFORMED_RESPONSE: 502,
        AI_PROVIDER_ERROR: 502,
      };
      return {
        ok: false,
        status: statusMap[nluRes.errorCode] || 503,
        code: nluRes.errorCode,
        message: `${nluRes.message} You can continue using the structured form fields without AI NLU.`,
      };
    }

    const nlu = nluRes.data;
    const updatedFacts: FactsMap = { ...session.collectedFactsJson };
    const slotMap = new Map(journey.intakeSlots.map((s) => [s.slotKey, s]));
    const nextTurnNumber = session.turnCount + 1;
    let factEdited = false;

    for (const [k, rawVal] of Object.entries(nlu.extractedSlots)) {
      const slot = slotMap.get(k);
      if (!slot || rawVal === null || rawVal === undefined) continue;
      const normalized = normalizeSlotValue(slot, rawVal);
      if (!normalized.ok) continue;

      const prev = updatedFacts[k];
      if (prev && String(prev.value) !== String(normalized.value)) {
        factEdited = true;
      }

      updatedFacts[k] = {
        value: normalized.value,
        provenance:
          input.confirmedByUser && !nlu.ambiguityDetected
            ? 'CONFIRMED_CONVERSATIONAL'
            : 'CITIZEN_REPORTED',
        confirmedAt:
          input.confirmedByUser && !nlu.ambiguityDetected ? new Date().toISOString() : null,
        sourceTurnNumber: nextTurnNumber,
      };
    }

    const workflow = computeDeterministicWorkflowTransition({
      currentStage: session.currentStage,
      config: journey,
      facts: updatedFacts,
      factEdited,
      isUnsupportedIntent: !nlu.intentSupported || nlu.intentCategory === 'OUT_OF_SCOPE',
      isEscalationRequested: nlu.intentCategory === 'REQUEST_HUMAN_ESCALATION',
    });

    const rules = evaluateRequirements(journey, updatedFacts, workflow.selectedPathwayCode);
    const uncertaintyFlag = nlu.ambiguityDetected || nlu.intentCategory === 'AMBIGUOUS_NOISE';
    let uncertaintyReason: string | null = nlu.ambiguityReason || null;

    // Retrieval strictly pinned to session's knowledgePackId
    const retrievedChunks = await knowledgeRetrievalService.retrieve({
      callerScope: 'PINNED_SESSION',
      pinnedPackId: session.knowledgePackId,
      queryText: scrubbed.redactedText,
      expandedTerms: nlu.englishSearchKeywords,
      limit: 4,
    });
    const citations = knowledgeRetrievalService.toCitations(retrievedChunks);

    let assistantMessage = '';
    let claimVerifications: ClaimVerification[] = [];
    let llmInTokens = nluRes.usage.inputTokens ?? null;
    let llmOutTokens = nluRes.usage.outputTokens ?? null;

    if (workflow.nextStage === 'UNSUPPORTED') {
      uncertaintyReason = 'Query is outside the configured Citizen Service Journey scope.';
      assistantMessage =
        activeLang.startsWith('hi')
          ? 'यह विषय इस अधिकृत नागरिक सेवा यात्रा के दायरे से बाहर है। कृपया कृषि/खरीद सेवा से संबंधित प्रश्न पूछें।'
          : 'This topic is outside the scope of the configured Citizen Service Journey. Please ask about steps or documents for this service.';
    } else if (nlu.intentCategory === 'ASK_REQUIREMENT_QUESTION') {
      if (retrievedChunks.length === 0) {
        assistantMessage = buildInsufficientEvidenceReply(activeLang);
        uncertaintyReason = 'No retrieved approved passage met minimum relevance.';
      } else {
        const expl = await this.gemini.generateGroundedExplanation({
          redactedQuestion: scrubbed.redactedText,
          language: activeLang,
          retrievedChunks,
          journeyDisclaimer: journey.disclaimerEn,
        });
        if (!expl.ok) {
          return {
            ok: false,
            status: 503,
            code: expl.errorCode,
            message: `${expl.message} Retrieved approved snippets remain visible in Citations.`,
          };
        }
        llmInTokens = (llmInTokens || 0) + (expl.usage.inputTokens || 0);
        llmOutTokens = (llmOutTokens || 0) + (expl.usage.outputTokens || 0);

        const verification = verifyClaimsAgainstPassages(expl.data, retrievedChunks, activeLang);
        claimVerifications = verification.claimVerifications;
        assistantMessage = verification.safeReplyText;
        if (!verification.allSupported) {
          uncertaintyReason = 'One or more generated claims lacked exact passage alignment and were suppressed.';
        }
      }
    } else {
      const readinessPreview = buildHonestReadinessSummary({
        config: journey,
        facts: updatedFacts,
        rules,
        uncertaintyFlag,
      });
      const nextSlot = workflow.nextPromptSlotKey ? slotMap.get(workflow.nextPromptSlotKey) || null : null;
      assistantMessage = buildLocalizedSlotPrompt(nextSlot, activeLang, readinessPreview);
      if (uncertaintyFlag && uncertaintyReason) {
        assistantMessage = `${uncertaintyReason} — ${assistantMessage}`;
      }
    }

    const readinessAfter = buildHonestReadinessSummary({
      config: journey,
      facts: updatedFacts,
      rules,
      uncertaintyFlag: Boolean(uncertaintyFlag || uncertaintyReason),
      isEscalated: workflow.nextStage === 'ESCALATED',
    });

    const stageBefore = session.currentStage;
    const nextVersion = session.version + 1;
    const now = new Date();
    const latencyMs = Date.now() - started;

    const turnView: ServiceTurnView = {
      turnNumber: nextTurnNumber,
      inputMode: input.providerConfidence !== undefined ? 'VOICE_STT' : 'TEXT',
      redactedUserText: scrubbed.redactedText,
      providerConfidence:
        typeof input.providerConfidence === 'number' && Number.isFinite(input.providerConfidence)
          ? input.providerConfidence
          : null,
      confirmedAt: input.confirmedByUser ? now.toISOString() : null,
      stageBefore,
      stageAfter: workflow.nextStage,
      assistantMessage,
      claimVerifications,
      citations,
      latencyMs,
      createdAt: now.toISOString(),
    };

    if (!isDatabaseConfigured()) {
      session.currentStage = workflow.nextStage;
      session.selectedPathwayCode = workflow.selectedPathwayCode;
      session.collectedFactsJson = updatedFacts;
      session.requirementAssessmentJson = { rules };
      session.checklistJson = readinessAfter.checklist as unknown as Array<Record<string, unknown>>;
      session.uncertaintyFlag = Boolean(uncertaintyFlag || uncertaintyReason);
      session.uncertaintyReason = uncertaintyReason;
      session.turnCount = nextTurnNumber;
      session.version = nextVersion;
      session.lastActivityAt = now;
      session.updatedAt = now;
      memTurns.set(session.id, [...(memTurns.get(session.id) || []), turnView]);
    } else {
      await db.transaction(async (tx) => {
        const updatedRows = await tx
          .update(serviceSessions)
          .set({
            currentStage: workflow.nextStage,
            selectedPathwayCode: workflow.selectedPathwayCode,
            collectedFactsJson: updatedFacts,
            requirementAssessmentJson: { rules },
            checklistJson: readinessAfter.checklist as unknown as Array<Record<string, unknown>>,
            uncertaintyFlag: Boolean(uncertaintyFlag || uncertaintyReason),
            uncertaintyReason,
            turnCount: nextTurnNumber,
            version: nextVersion,
            lastActivityAt: now,
            updatedAt: now,
          })
          .where(and(eq(serviceSessions.id, session.id), eq(serviceSessions.version, session.version)))
          .returning();

        if (updatedRows.length === 0) {
          throw new Error('CONCURRENT_MODIFICATION');
        }

        await tx.insert(serviceSessionTurns).values({
          sessionId: session.id,
          turnNumber: nextTurnNumber,
          inputMode: turnView.inputMode,
          redactedUserText: turnView.redactedUserText,
          providerConfidence: turnView.providerConfidence,
          confirmedAt: input.confirmedByUser ? now : null,
          extractedJson: nlu.extractedSlots as Record<string, unknown>,
          stageBefore,
          stageAfter: workflow.nextStage,
          assistantMessage,
          claimVerificationsJson: claimVerifications as unknown as Array<Record<string, unknown>>,
          citationsJson: citations as unknown as Array<Record<string, unknown>>,
          latencyMs,
          llmInputTokens: llmInTokens,
          llmOutputTokens: llmOutTokens,
          estimatedCostUsd: null,
        });
      });
      session.currentStage = workflow.nextStage;
      session.selectedPathwayCode = workflow.selectedPathwayCode;
      session.collectedFactsJson = updatedFacts;
      session.uncertaintyFlag = Boolean(uncertaintyFlag || uncertaintyReason);
      session.uncertaintyReason = uncertaintyReason;
      session.turnCount = nextTurnNumber;
      session.version = nextVersion;
      session.updatedAt = now;
    }

    let audioBase64: string | null = null;
    if (input.generateTts && isGnaniConfigured()) {
      const tts = await synthesizeWithGnani(assistantMessage, activeLang);
      audioBase64 = tts.audioBase64;
    }

    const snapshot = await this.buildSnapshot(session);
    const responseBody = {
      snapshot,
      assistantReply: assistantMessage,
      audioBase64,
      citations,
      claimVerifications,
      redactionWarning,
      uncertaintyFlag: snapshot.uncertaintyFlag,
      replayedFromIdempotency: false,
    };

    await this.saveIdempotency(
      session.id,
      input.idempotencyKey,
      'POST:/turns/message',
      idem.requestHash,
      200,
      responseBody as unknown as Record<string, unknown>,
    );

    return { ok: true, status: 200, body: responseBody };
  }

  /**
   * Deterministic fact update/correction (works even when external LLM NLU is unavailable).
   */
  async patchFacts(input: {
    sessionPublicId: string;
    presentedCookie: string;
    userUid?: string | null;
    updates: Record<string, unknown>;
    expectedVersion?: number;
    idempotencyKey?: string;
    reason?: string;
  }): Promise<
    | { ok: true; status: number; snapshot: ServiceSessionSnapshot; replayedFromIdempotency: boolean }
    | { ok: false; status: number; code: string; message: string; snapshot?: ServiceSessionSnapshot }
  > {
    const auth = await this.loadAuthorizedSession(input);
    if (!auth.ok) return auth;
    const session = auth.session;

    const idem = await this.checkIdempotency(session.id, input.idempotencyKey, 'PATCH:/facts', {
      updates: input.updates,
      expectedVersion: input.expectedVersion,
    });
    if (idem.hit && idem.conflict) {
      return { ok: false, status: 409, code: 'IDEMPOTENCY_CONFLICT', message: 'Idempotency-Key payload mismatch.' };
    }
    if (idem.hit && !idem.conflict) {
      return {
        ok: true,
        status: idem.status,
        snapshot: (idem.body as { snapshot: ServiceSessionSnapshot }).snapshot,
        replayedFromIdempotency: true,
      };
    }

    if (input.expectedVersion !== undefined && input.expectedVersion !== session.version) {
      return {
        ok: false,
        status: 409,
        code: 'VERSION_CONFLICT',
        message: `Expected version ${input.expectedVersion} but server has ${session.version}.`,
        snapshot: await this.buildSnapshot(session),
      };
    }

    const journey = await this.getJourneyForSession(session);
    const slotMap = new Map(journey.intakeSlots.map((s) => [s.slotKey, s]));
    const updatedFacts: FactsMap = { ...session.collectedFactsJson };
    const nextTurnNumber = session.turnCount + 1;
    let factEdited = false;

    for (const [k, rawVal] of Object.entries(input.updates || {})) {
      const slot = slotMap.get(k);
      if (!slot) {
        return { ok: false, status: 400, code: 'INVALID_SLOT_KEY', message: `Unknown fact field: ${k}` };
      }
      const normalized = normalizeSlotValue(slot, rawVal);
      if (!normalized.ok) {
        return { ok: false, status: 400, code: 'INVALID_SLOT_VALUE', message: normalized.error };
      }
      if (updatedFacts[k] && String(updatedFacts[k]!.value) !== String(normalized.value)) {
        factEdited = true;
      }
      const entry: CollectedFactEntry = {
        value: normalized.value,
        provenance: 'CONFIRMED_CONVERSATIONAL',
        confirmedAt: new Date().toISOString(),
        sourceTurnNumber: nextTurnNumber,
      };
      updatedFacts[k] = entry;
    }

    const workflow = computeDeterministicWorkflowTransition({
      currentStage: session.currentStage,
      config: journey,
      facts: updatedFacts,
      factEdited,
    });
    const rules = evaluateRequirements(journey, updatedFacts, workflow.selectedPathwayCode);
    const readiness = buildHonestReadinessSummary({
      config: journey,
      facts: updatedFacts,
      rules,
      uncertaintyFlag: false,
    });

    const nextSlot = workflow.nextPromptSlotKey ? slotMap.get(workflow.nextPromptSlotKey) || null : null;
    const assistantMsg = buildLocalizedSlotPrompt(nextSlot, session.language, readiness);
    const now = new Date();
    const nextVersion = session.version + 1;

    const turnView: ServiceTurnView = {
      turnNumber: nextTurnNumber,
      inputMode: 'FACT_EDIT',
      redactedUserText: `Structured fact update: ${Object.keys(input.updates).join(', ')}`,
      providerConfidence: null,
      confirmedAt: now.toISOString(),
      stageBefore: session.currentStage,
      stageAfter: workflow.nextStage,
      assistantMessage: assistantMsg,
      claimVerifications: [],
      citations: [],
      latencyMs: 0,
      createdAt: now.toISOString(),
    };

    if (!isDatabaseConfigured()) {
      session.currentStage = workflow.nextStage;
      session.selectedPathwayCode = workflow.selectedPathwayCode;
      session.collectedFactsJson = updatedFacts;
      session.requirementAssessmentJson = { rules };
      session.checklistJson = readiness.checklist as unknown as Array<Record<string, unknown>>;
      session.uncertaintyFlag = false;
      session.uncertaintyReason = null;
      session.turnCount = nextTurnNumber;
      session.version = nextVersion;
      session.updatedAt = now;
      memTurns.set(session.id, [...(memTurns.get(session.id) || []), turnView]);
    } else {
      await db.transaction(async (tx) => {
        const res = await tx
          .update(serviceSessions)
          .set({
            currentStage: workflow.nextStage,
            selectedPathwayCode: workflow.selectedPathwayCode,
            collectedFactsJson: updatedFacts,
            requirementAssessmentJson: { rules },
            checklistJson: readiness.checklist as unknown as Array<Record<string, unknown>>,
            uncertaintyFlag: false,
            uncertaintyReason: null,
            turnCount: nextTurnNumber,
            version: nextVersion,
            lastActivityAt: now,
            updatedAt: now,
          })
          .where(and(eq(serviceSessions.id, session.id), eq(serviceSessions.version, session.version)))
          .returning();

        if (res.length === 0) throw new Error('CONCURRENT_MODIFICATION');

        await tx.insert(serviceSessionTurns).values({
          sessionId: session.id,
          turnNumber: nextTurnNumber,
          inputMode: 'FACT_EDIT',
          redactedUserText: turnView.redactedUserText,
          providerConfidence: null,
          confirmedAt: now,
          extractedJson: input.updates,
          stageBefore: session.currentStage,
          stageAfter: workflow.nextStage,
          assistantMessage: assistantMsg,
          claimVerificationsJson: [],
          citationsJson: [],
          latencyMs: 0,
        });
      });

      session.currentStage = workflow.nextStage;
      session.selectedPathwayCode = workflow.selectedPathwayCode;
      session.collectedFactsJson = updatedFacts;
      session.uncertaintyFlag = false;
      session.uncertaintyReason = null;
      session.turnCount = nextTurnNumber;
      session.version = nextVersion;
      session.updatedAt = now;
    }

    await this.logAudit(session.id, 'FACTS_UPDATED', 'CITIZEN', {
      updatedKeys: Object.keys(input.updates),
      factEdited,
      stageAfter: workflow.nextStage,
    });

    const snapshot = await this.buildSnapshot(session);
    await this.saveIdempotency(session.id, input.idempotencyKey, 'PATCH:/facts', idem.requestHash, 200, {
      snapshot,
    });
    return { ok: true, status: 200, snapshot, replayedFromIdempotency: false };
  }

  /**
   * Server-authoritative confirmation and Service-Readiness Case File generation.
   */
  async confirmAndGenerateCaseFile(input: {
    sessionPublicId: string;
    presentedCookie: string;
    userUid?: string | null;
    expectedVersion?: number;
    idempotencyKey?: string;
  }): Promise<
    | { ok: true; status: number; caseFile: CaseFileStructuredPayload; snapshot: ServiceSessionSnapshot; replayedFromIdempotency: boolean }
    | { ok: false; status: number; code: string; message: string; snapshot?: ServiceSessionSnapshot }
  > {
    const auth = await this.loadAuthorizedSession(input);
    if (!auth.ok) return auth;
    const session = auth.session;

    const idem = await this.checkIdempotency(session.id, input.idempotencyKey, 'POST:/confirm', {
      expectedVersion: input.expectedVersion,
    });
    if (idem.hit && idem.conflict) {
      return { ok: false, status: 409, code: 'IDEMPOTENCY_CONFLICT', message: 'Idempotency-Key conflict.' };
    }
    if (idem.hit && !idem.conflict) {
      const b = idem.body as { caseFile: CaseFileStructuredPayload; snapshot: ServiceSessionSnapshot };
      return { ok: true, status: idem.status, ...b, replayedFromIdempotency: true };
    }

    if (input.expectedVersion !== undefined && input.expectedVersion !== session.version) {
      return {
        ok: false,
        status: 409,
        code: 'VERSION_CONFLICT',
        message: `Expected version ${input.expectedVersion} but server has ${session.version}.`,
        snapshot: await this.buildSnapshot(session),
      };
    }

    const journey = await this.getJourneyForSession(session);
    const missing = getMissingRequiredSlots(journey, session.collectedFactsJson);
    if (missing.length > 0) {
      return {
        ok: false,
        status: 400,
        code: 'INCOMPLETE_INTAKE',
        message: `Missing required facts before Case File generation: ${missing.map((m) => m.slotKey).join(', ')}`,
      };
    }

    const unconfirmedKeys = Object.entries(session.collectedFactsJson)
      .filter(([, entry]) => entry.provenance === 'CITIZEN_REPORTED')
      .map(([k]) => k);
    if (unconfirmedKeys.length > 0) {
      return {
        ok: false,
        status: 400,
        code: 'UNCONFIRMED_FACTS',
        message: `Unconfirmed conversational facts must be explicitly confirmed first: ${unconfirmedKeys.join(', ')}`,
      };
    }

    let workflow;
    try {
      workflow = computeDeterministicWorkflowTransition({
        currentStage: session.currentStage,
        config: journey,
        facts: session.collectedFactsJson,
        explicitUserConfirmationAccepted: true,
      });
    } catch (err) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_CONFIRMATION_STAGE',
        message: err instanceof Error ? err.message : 'Session is not ready for final confirmation.',
      };
    }

    const rules = evaluateRequirements(journey, session.collectedFactsJson, workflow.selectedPathwayCode);
    const readiness = buildHonestReadinessSummary({
      config: journey,
      facts: session.collectedFactsJson,
      rules,
      uncertaintyFlag: session.uncertaintyFlag,
    });

    const retrieved = await knowledgeRetrievalService.retrieve({
      callerScope: 'PINNED_SESSION',
      pinnedPackId: session.knowledgePackId,
      queryText: `${journey.journeyCode} ${workflow.selectedPathwayCode || ''} requirements checklist`,
      limit: 6,
    });
    const citations = knowledgeRetrievalService.toCitations(retrieved);
    const turns = await this.getTurnsForSession(session.id);
    const allClaimVerifications = turns.flatMap((t) => t.claimVerifications);

    const caseReference = generateCaseReference();
    const casePayload = buildCaseFilePayload({
      caseReference,
      journey,
      journeyVersion: session.journeyVersion,
      knowledgePackVersion: session.knowledgePackVersion,
      sourceDocVersions: session.sourceDocVersionsJson,
      selectedPathwayCode: workflow.selectedPathwayCode,
      readiness,
      citations,
      claimVerifications: allClaimVerifications,
    });

    const now = new Date();
    const nextVersion = session.version + 1;

    if (!isDatabaseConfigured()) {
      const caseRec: InternalCaseFileRecord = {
        id: nextMemCaseId++,
        caseReference,
        sessionId: session.id,
        journeyCode: session.journeyCode,
        journeyVersion: session.journeyVersion,
        knowledgePackVersion: session.knowledgePackVersion,
        credentialHash: session.credentialHash,
        userUid: session.userUid,
        readinessStatus: casePayload.readinessStatus,
        disclaimerText: casePayload.disclaimerText,
        structuredPayloadJson: casePayload,
        retentionExpiresAt: session.retentionExpiresAt,
        generatedAt: now,
        updatedAt: now,
      };
      memCases.set(caseReference, caseRec);
      session.currentStage = 'CASE_FILE_GENERATED';
      session.version = nextVersion;
      session.updatedAt = now;
    } else {
      await db.transaction(async (tx) => {
        const res = await tx
          .update(serviceSessions)
          .set({
            currentStage: 'CASE_FILE_GENERATED',
            version: nextVersion,
            lastActivityAt: now,
            updatedAt: now,
          })
          .where(and(eq(serviceSessions.id, session.id), eq(serviceSessions.version, session.version)))
          .returning();

        if (res.length === 0) throw new Error('CONCURRENT_MODIFICATION');

        await tx.insert(serviceCaseFiles).values({
          caseReference,
          sessionId: session.id,
          journeyCode: session.journeyCode,
          journeyVersion: session.journeyVersion,
          knowledgePackVersion: session.knowledgePackVersion,
          credentialHash: session.credentialHash,
          userUid: session.userUid,
          readinessStatus: casePayload.readinessStatus,
          disclaimerText: casePayload.disclaimerText,
          structuredPayloadJson: casePayload as unknown as Record<string, unknown>,
          retentionExpiresAt: session.retentionExpiresAt,
        });
      });
      session.currentStage = 'CASE_FILE_GENERATED';
      session.version = nextVersion;
      session.updatedAt = now;
    }

    await this.logAudit(session.id, 'CASE_FILE_GENERATED', 'CITIZEN', {
      caseReference,
      readinessStatus: casePayload.readinessStatus,
    });

    const snapshot = await this.buildSnapshot(session);
    await this.saveIdempotency(session.id, input.idempotencyKey, 'POST:/confirm', idem.requestHash, 201, {
      caseFile: casePayload,
      snapshot,
    });

    return { ok: true, status: 201, caseFile: casePayload, snapshot, replayedFromIdempotency: false };
  }

  async getCaseFile(input: {
    caseReference: string;
    presentedCookie: string;
    userUid?: string | null;
  }): Promise<
    | { ok: true; caseFile: CaseFileStructuredPayload }
    | { ok: false; status: number; code: string; message: string }
  > {
    let rec: InternalCaseFileRecord | undefined;
    if (!isDatabaseConfigured()) {
      rec = memCases.get(input.caseReference);
    } else {
      const [row] = await db
        .select()
        .from(serviceCaseFiles)
        .where(eq(serviceCaseFiles.caseReference, input.caseReference));
      if (row) {
        rec = {
          ...row,
          structuredPayloadJson: row.structuredPayloadJson as unknown as CaseFileStructuredPayload,
        };
      }
    }

    if (!rec) {
      return { ok: false, status: 404, code: 'CASE_NOT_FOUND', message: 'Case File not found.' };
    }

    const uidMatches = Boolean(input.userUid && rec.userUid && input.userUid === rec.userUid);
    const cookieMatches = verifyServiceSessionCredential(input.presentedCookie, rec.credentialHash);
    if (!uidMatches && !cookieMatches) {
      return { ok: false, status: 403, code: 'CASE_FORBIDDEN', message: 'Not authorized to view this Case File.' };
    }

    return { ok: true, caseFile: rec.structuredPayloadJson };
  }

  async createEscalation(input: {
    sessionPublicId: string;
    presentedCookie: string;
    userUid?: string | null;
    triggerReason: string;
    citizenNote?: string | null;
    expectedVersion?: number;
    idempotencyKey?: string;
  }): Promise<
    | { ok: true; status: number; referral: CitizenReferralSummary; snapshot: ServiceSessionSnapshot }
    | { ok: false; status: number; code: string; message: string }
  > {
    const auth = await this.loadAuthorizedSession(input);
    if (!auth.ok) return auth;
    const session = auth.session;

    if (input.expectedVersion !== undefined && input.expectedVersion !== session.version) {
      return { ok: false, status: 409, code: 'VERSION_CONFLICT', message: 'Concurrent session version conflict.' };
    }

    const journey = await this.getJourneyForSession(session);
    const rules = evaluateRequirements(journey, session.collectedFactsJson, session.selectedPathwayCode);
    const readiness = buildHonestReadinessSummary({
      config: journey,
      facts: session.collectedFactsJson,
      rules,
      uncertaintyFlag: session.uncertaintyFlag,
      isEscalated: true,
    });

    const cleanNote = input.citizenNote
      ? redactSensitiveCitizenText(input.citizenNote).redactedText.slice(0, 500)
      : null;

    const referral = buildCitizenReadyReferral({
      journey,
      triggerReason: input.triggerReason.trim().slice(0, 200) || 'Citizen requested human assistance',
      citizenNote: cleanNote,
      readiness,
    });

    const now = new Date();
    const nextVersion = session.version + 1;

    if (!isDatabaseConfigured()) {
      memEscalations.set(referral.escalationRef, { ...referral, sessionId: session.id, caseFileId: null });
      session.currentStage = 'ESCALATED';
      session.version = nextVersion;
      session.updatedAt = now;
    } else {
      await db.transaction(async (tx) => {
        await tx
          .update(serviceSessions)
          .set({
            currentStage: 'ESCALATED',
            version: nextVersion,
            lastActivityAt: now,
            updatedAt: now,
          })
          .where(eq(serviceSessions.id, session.id));

        await tx.insert(serviceEscalations).values({
          escalationRef: referral.escalationRef,
          sessionId: session.id,
          referralType: referral.referralType,
          externalSubmissionVerified: false,
          triggerReason: referral.triggerReason,
          citizenNote: referral.citizenNote,
          handoffContextJson: referral as unknown as Record<string, unknown>,
          status: referral.status,
        });
      });
      session.currentStage = 'ESCALATED';
      session.version = nextVersion;
      session.updatedAt = now;
    }

    await this.logAudit(session.id, 'CITIZEN_REFERRAL_SUMMARY_CREATED', 'CITIZEN', {
      escalationRef: referral.escalationRef,
      externalSubmissionVerified: false,
    });

    return { ok: true, status: 201, referral, snapshot: await this.buildSnapshot(session) };
  }

  async revokeSession(input: {
    sessionPublicId: string;
    presentedCookie: string;
    userUid?: string | null;
  }): Promise<{ ok: true } | { ok: false; status: number; code: string; message: string }> {
    const auth = await this.loadAuthorizedSession(input);
    if (!auth.ok) return auth;
    const now = new Date();

    if (!isDatabaseConfigured()) {
      auth.session.revokedAt = now;
    } else {
      await db
        .update(serviceSessions)
        .set({ revokedAt: now, updatedAt: now })
        .where(eq(serviceSessions.id, auth.session.id));
    }
    await this.logAudit(auth.session.id, 'SESSION_REVOKED', 'CITIZEN', {});
    return { ok: true };
  }

  async deleteSession(input: {
    sessionPublicId: string;
    presentedCookie: string;
    userUid?: string | null;
  }): Promise<{ ok: true } | { ok: false; status: number; code: string; message: string }> {
    const auth = await this.loadAuthorizedSession(input);
    if (!auth.ok) return auth;

    if (!isDatabaseConfigured()) {
      memSessions.delete(auth.session.sessionPublicId);
      memTurns.delete(auth.session.id);
      for (const [k, v] of memCases.entries()) {
        if (v.sessionId === auth.session.id) memCases.delete(k);
      }
      for (const [k, v] of memEscalations.entries()) {
        if (v.sessionId === auth.session.id) memEscalations.delete(k);
      }
    } else {
      await db.delete(serviceSessions).where(eq(serviceSessions.id, auth.session.id));
    }

    await this.logAudit(null, 'SESSION_PERMANENTLY_ERASED', 'CITIZEN', {
      sessionPublicId: auth.session.sessionPublicId,
    });
    return { ok: true };
  }

  async purgeExpiredRecords(): Promise<{ purgedSessions: number; purgedAudits: number }> {
    const now = new Date();
    if (!isDatabaseConfigured()) {
      let purgedSessions = 0;
      for (const [k, s] of memSessions.entries()) {
        if (s.retentionExpiresAt.getTime() <= now.getTime()) {
          memSessions.delete(k);
          purgedSessions += 1;
        }
      }
      return { purgedSessions, purgedAudits: 0 };
    }

    const delSessions = await db
      .delete(serviceSessions)
      .where(lte(serviceSessions.retentionExpiresAt, now))
      .returning({ id: serviceSessions.id });
    const delAudits = await db
      .delete(serviceAuditEvents)
      .where(lte(serviceAuditEvents.retentionExpiresAt, now))
      .returning({ id: serviceAuditEvents.id });

    return { purgedSessions: delSessions.length, purgedAudits: delAudits.length };
  }
}

export const serviceOrchestrator = new ServiceOrchestrator();
