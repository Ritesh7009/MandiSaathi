import express from 'express';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { ENV } from '../config/env.ts';
import { getGeminiBudgetStatus } from '../integrations/geminiClient.ts';
import {
  buildApiError,
  isAdminRequest,
  rateLimitMiddleware,
  voiceRateLimiter,
} from '../middleware/security.ts';
import { journeyRegistryService } from '../services/journeyRegistryService.ts';
import { knowledgeIngestionService } from '../services/knowledgeIngestionService.ts';
import { knowledgeRetrievalService } from '../services/knowledgeRetrievalService.ts';
import { renderPrintableCaseFileHtml } from '../services/caseFileGenerator.ts';
import { serviceOrchestrator } from '../services/serviceOrchestrator.ts';
import {
  clearServiceSessionCookie,
  extractPresentedServiceCookie,
  perSessionTurnRateLimiter,
  serviceCsrfGuard,
  setServiceSessionCookie,
} from '../services/serviceSessionAuth.ts';
import {
  listEvalRuns,
  runServiceEvaluation,
  type DatasetSplit,
  type EvalExecutionType,
  type EvalMode,
} from '../eval/evaluationRunner.ts';
import type { LifecycleStatus, PackScope } from '../types/serviceTypes.ts';

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
});

const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

const CreateSessionBodySchema = z.object({
  journeyCode: z.string().trim().min(2).max(120).optional(),
  language: z.string().trim().min(2).max(10).optional(),
});

const ConfirmedTurnBodySchema = z.object({
  text: z.string().max(1500),
  language: z.string().trim().min(2).max(10).optional(),
  expectedVersion: z.number().int().min(1),
  confirmedByUser: z.boolean().optional(),
  draftId: z.string().trim().min(4).max(64).nullable().optional(),
  generateTts: z.boolean().optional(),
});

const PatchFactsBodySchema = z.object({
  updates: z.record(z.string(), z.unknown()).refine((u) => Object.keys(u).length > 0, {
    message: 'updates object must contain at least one field.',
  }),
  expectedVersion: z.number().int().min(1),
});

const ConfirmBodySchema = z.object({
  expectedVersion: z.number().int().min(1),
});

const EscalateBodySchema = z.object({
  reason: z.string().trim().min(2).max(250).optional(),
  citizenNote: z.string().max(800).nullable().optional(),
  expectedVersion: z.number().int().min(1),
});

function requireIdempotencyKeyHeader(req: Request, res: Response): string | null {
  const key = req.header('Idempotency-Key')?.trim() || '';
  if (key.length < 6 || key.length > 128) {
    res.status(400).json(
      buildApiError(
        400,
        'IDEMPOTENCY_KEY_REQUIRED',
        'Idempotency-Key header (6-128 chars) is required for this mutation.',
        req.path,
      ),
    );
    return null;
  }
  return key;
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function noStorePrivateMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}

function requireFeatureEnabled(req: Request, res: Response, next: NextFunction) {
  if (!ENV.SERVICE_NAVIGATOR_ENABLED) {
    return res
      .status(404)
      .json(buildApiError(404, 'Not Found', 'Citizen Service Navigator feature flag is disabled.', req.path));
  }
  return next();
}

function checkSessionTurnRateLimit(sessionPublicId: string, reqPath: string, res: Response): boolean {
  const { allowed } = perSessionTurnRateLimiter.consume(`svc:${sessionPublicId}`, 25);
  if (!allowed) {
    res.setHeader('Retry-After', '30');
    res.status(429).json(
      buildApiError(429, 'Too Many Requests', 'Session turn rate limit exceeded. Please wait briefly.', reqPath),
    );
    return false;
  }
  return true;
}

export function createServiceRouter() {
  const router = express.Router();
  router.use(requireFeatureEnabled);
  router.use(serviceCsrfGuard);
  router.use('/sessions', noStorePrivateMiddleware);
  router.use('/cases', noStorePrivateMiddleware);
  router.use('/admin', noStorePrivateMiddleware);

  // --- Journey Discovery ---
  router.get(
    '/journeys',
    asyncHandler(async (_req: Request, res: Response) => {
      const list = await journeyRegistryService.listAvailableJourneys({
        includeDevDemo: ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY,
      });
      res.json({
        journeys: list.map((j) => ({
          journeyCode: j.journeyCode,
          version: j.version,
          packScope: j.packScope,
          lifecycleStatus: j.lifecycleStatus,
          titleEn: j.titleEn,
          titleHi: j.titleHi,
          titlePa: j.titlePa,
          descriptionEn: j.descriptionEn,
          descriptionHi: j.descriptionHi,
          ruleVersion: j.ruleVersion,
          disclaimerEn: j.configJson.disclaimerEn,
          disclaimerHi: j.configJson.disclaimerHi,
          intakeSlots: j.configJson.intakeSlots,
          pathways: j.configJson.pathways,
        })),
        allowDevDemoJourney: ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY,
      });
    }),
  );

  // --- Session Creation & Listing ---
  router.post(
    '/sessions',
    rateLimitMiddleware(voiceRateLimiter, 15, 'Too many service session starts. Please wait briefly.', 30),
    asyncHandler(async (req: Request, res: Response) => {
      const parsed = CreateSessionBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res
          .status(400)
          .json(buildApiError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid session payload.', req.path));
      }

      const created = await serviceOrchestrator.createSession({
        journeyCode: parsed.data.journeyCode,
        language: parsed.data.language || 'hi',
        userUid: req.user?.uid ?? null,
      });
      if (!created.ok) {
        return res.status(created.status).json(buildApiError(created.status, created.code, created.message, req.path));
      }

      setServiceSessionCookie(req, res, created.cookieValue);
      return res.status(201).json({ snapshot: created.snapshot });
    }),
  );

  router.get(
    '/sessions',
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user?.uid) {
        return res
          .status(401)
          .json(buildApiError(401, 'Unauthorized', 'Sign in to list your saved service sessions.', req.path));
      }
      const list = await serviceOrchestrator.listUserSessions(req.user.uid);
      return res.json({ sessions: list });
    }),
  );

  router.get(
    '/sessions/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const result = await serviceOrchestrator.getSessionSnapshot({
        sessionPublicId: String(req.params.id || '').trim(),
        presentedCookie: extractPresentedServiceCookie(req),
        userUid: req.user?.uid ?? null,
      });
      if (!result.ok) {
        return res.status(result.status).json(buildApiError(result.status, result.code, result.message, req.path));
      }
      return res.json({ snapshot: result.snapshot });
    }),
  );

  // --- Voice Draft (RAM-only Gnani STT, bound to server draftId, NEVER bypasses confirmation) ---
  router.post(
    '/sessions/:id/turns/voice',
    rateLimitMiddleware(voiceRateLimiter, 20, 'Voice rate limit exceeded. Please wait briefly.', 15),
    audioUpload.single('audio'),
    asyncHandler(async (req: Request, res: Response) => {
      const sessionPublicId = String(req.params.id || '').trim();
      if (!checkSessionTurnRateLimit(sessionPublicId, req.path, res)) return;

      const abortController = new AbortController();
      res.on('close', () => {
        if (!res.writableFinished) {
          abortController.abort();
        }
      });

      const result = await serviceOrchestrator.processVoiceDraft({
        sessionPublicId,
        presentedCookie: extractPresentedServiceCookie(req),
        userUid: req.user?.uid ?? null,
        audioBuffer: req.file?.buffer || Buffer.alloc(0),
        filename: req.file?.originalname || 'recording.wav',
        mimeType: req.file?.mimetype || 'audio/wav',
        language: typeof req.body?.language === 'string' ? req.body.language : undefined,
        abortSignal: abortController.signal,
      });

      if (!result.ok) {
        return res.status(result.status).json(buildApiError(result.status, result.code, result.message, req.path));
      }
      return res.json(result.draft);
    }),
  );

  // --- Confirmed Conversational Turn (client providerConfidence ignored; server draftId validated) ---
  router.post(
    '/sessions/:id/turns/message',
    rateLimitMiddleware(voiceRateLimiter, 30, 'Conversation rate limit exceeded. Please wait briefly.', 10),
    asyncHandler(async (req: Request, res: Response) => {
      const sessionPublicId = String(req.params.id || '').trim();
      if (!checkSessionTurnRateLimit(sessionPublicId, req.path, res)) return;

      const idempotencyKey = requireIdempotencyKeyHeader(req, res);
      if (!idempotencyKey) return;

      const parsed = ConfirmedTurnBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const missingVersion = parsed.error.issues.some((i) => i.path[0] === 'expectedVersion');
        return res
          .status(400)
          .json(
            buildApiError(
              400,
              missingVersion ? 'VERSION_REQUIRED' : 'VALIDATION_ERROR',
              parsed.error.issues[0]?.message || 'Invalid turn payload.',
              req.path,
            ),
          );
      }

      const result = await serviceOrchestrator.processConfirmedMessage({
        sessionPublicId,
        presentedCookie: extractPresentedServiceCookie(req),
        userUid: req.user?.uid ?? null,
        text: parsed.data.text,
        language: parsed.data.language,
        expectedVersion: parsed.data.expectedVersion,
        idempotencyKey,
        confirmedByUser: Boolean(parsed.data.confirmedByUser),
        draftId: parsed.data.draftId ?? null,
        generateTts: Boolean(parsed.data.generateTts),
      });

      if (!result.ok) {
        return res.status(result.status).json({
          ...buildApiError(result.status, result.code, result.message, req.path),
          ...(result.snapshot ? { snapshot: result.snapshot } : {}),
        });
      }
      return res.status(result.status).json(result.body);
    }),
  );

  // --- Deterministic Structured Fact Update / Correction ---
  router.patch(
    '/sessions/:id/facts',
    asyncHandler(async (req: Request, res: Response) => {
      const sessionPublicId = String(req.params.id || '').trim();
      if (!checkSessionTurnRateLimit(sessionPublicId, req.path, res)) return;

      const idempotencyKey = requireIdempotencyKeyHeader(req, res);
      if (!idempotencyKey) return;

      const parsed = PatchFactsBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const missingVersion = parsed.error.issues.some((i) => i.path[0] === 'expectedVersion');
        return res
          .status(400)
          .json(
            buildApiError(
              400,
              missingVersion ? 'VERSION_REQUIRED' : 'VALIDATION_ERROR',
              parsed.error.issues[0]?.message || 'updates object and expectedVersion are required.',
              req.path,
            ),
          );
      }

      const result = await serviceOrchestrator.patchFacts({
        sessionPublicId,
        presentedCookie: extractPresentedServiceCookie(req),
        userUid: req.user?.uid ?? null,
        updates: parsed.data.updates,
        expectedVersion: parsed.data.expectedVersion,
        idempotencyKey,
      });

      if (!result.ok) {
        return res.status(result.status).json({
          ...buildApiError(result.status, result.code, result.message, req.path),
          ...(result.snapshot ? { snapshot: result.snapshot } : {}),
        });
      }
      return res.status(result.status).json({
        snapshot: result.snapshot,
        replayedFromIdempotency: result.replayedFromIdempotency,
      });
    }),
  );

  // --- Final Citizen Confirmation & Case File Generation ---
  router.post(
    '/sessions/:id/confirm',
    asyncHandler(async (req: Request, res: Response) => {
      const sessionPublicId = String(req.params.id || '').trim();
      if (!checkSessionTurnRateLimit(sessionPublicId, req.path, res)) return;

      const idempotencyKey = requireIdempotencyKeyHeader(req, res);
      if (!idempotencyKey) return;

      const parsed = ConfirmBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const missingVersion = parsed.error.issues.some((i) => i.path[0] === 'expectedVersion');
        return res
          .status(400)
          .json(
            buildApiError(
              400,
              missingVersion ? 'VERSION_REQUIRED' : 'VALIDATION_ERROR',
              parsed.error.issues[0]?.message || 'expectedVersion is required to confirm.',
              req.path,
            ),
          );
      }

      const result = await serviceOrchestrator.confirmAndGenerateCaseFile({
        sessionPublicId,
        presentedCookie: extractPresentedServiceCookie(req),
        userUid: req.user?.uid ?? null,
        expectedVersion: parsed.data.expectedVersion,
        idempotencyKey,
      });

      if (!result.ok) {
        return res.status(result.status).json({
          ...buildApiError(result.status, result.code, result.message, req.path),
          ...(result.snapshot ? { snapshot: result.snapshot } : {}),
        });
      }
      return res.status(result.status).json({
        caseFile: result.caseFile,
        snapshot: result.snapshot,
        replayedFromIdempotency: result.replayedFromIdempotency,
      });
    }),
  );

  // --- Citizen-Ready Referral Summary / Escalation ---
  router.post(
    '/sessions/:id/escalate',
    asyncHandler(async (req: Request, res: Response) => {
      const sessionPublicId = String(req.params.id || '').trim();
      if (!checkSessionTurnRateLimit(sessionPublicId, req.path, res)) return;

      const idempotencyKey = requireIdempotencyKeyHeader(req, res);
      if (!idempotencyKey) return;

      const parsed = EscalateBodySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const missingVersion = parsed.error.issues.some((i) => i.path[0] === 'expectedVersion');
        return res
          .status(400)
          .json(
            buildApiError(
              400,
              missingVersion ? 'VERSION_REQUIRED' : 'VALIDATION_ERROR',
              parsed.error.issues[0]?.message || 'expectedVersion is required to escalate.',
              req.path,
            ),
          );
      }

      const result = await serviceOrchestrator.createEscalation({
        sessionPublicId,
        presentedCookie: extractPresentedServiceCookie(req),
        userUid: req.user?.uid ?? null,
        triggerReason: parsed.data.reason || 'Citizen requested human helpdesk / CSC referral summary',
        citizenNote: parsed.data.citizenNote ?? null,
        expectedVersion: parsed.data.expectedVersion,
        idempotencyKey,
      });

      if (!result.ok) {
        return res.status(result.status).json({
          ...buildApiError(result.status, result.code, result.message, req.path),
          ...(result.snapshot ? { snapshot: result.snapshot } : {}),
        });
      }
      return res.status(result.status).json({
        referral: result.referral,
        snapshot: result.snapshot,
        replayedFromIdempotency: result.replayedFromIdempotency,
      });
    }),
  );

  // --- Credential Revocation & Permanent Privacy Erasure ---
  router.post(
    '/sessions/:id/revoke',
    asyncHandler(async (req: Request, res: Response) => {
      const result = await serviceOrchestrator.revokeSession({
        sessionPublicId: String(req.params.id || '').trim(),
        presentedCookie: extractPresentedServiceCookie(req),
        userUid: req.user?.uid ?? null,
      });
      if (!result.ok) {
        return res.status(result.status).json(buildApiError(result.status, result.code, result.message, req.path));
      }
      clearServiceSessionCookie(req, res);
      return res.json({ revoked: true });
    }),
  );

  router.delete(
    '/sessions/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const result = await serviceOrchestrator.deleteSession({
        sessionPublicId: String(req.params.id || '').trim(),
        presentedCookie: extractPresentedServiceCookie(req),
        userUid: req.user?.uid ?? null,
      });
      if (!result.ok) {
        return res.status(result.status).json(buildApiError(result.status, result.code, result.message, req.path));
      }
      clearServiceSessionCookie(req, res);
      return res.json({ deleted: true });
    }),
  );

  // --- Case File Retrieval (JSON or Printable HTML) ---
  router.get(
    '/cases/:caseRef',
    asyncHandler(async (req: Request, res: Response) => {
      const result = await serviceOrchestrator.getCaseFile({
        caseReference: String(req.params.caseRef || '').trim(),
        presentedCookie: extractPresentedServiceCookie(req),
        userUid: req.user?.uid ?? null,
      });
      if (!result.ok) {
        return res.status(result.status).json(buildApiError(result.status, result.code, result.message, req.path));
      }
      if (req.query.format === 'printable') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(renderPrintableCaseFileHtml(result.caseFile));
      }
      return res.json({ caseFile: result.caseFile });
    }),
  );

  // --- Strictly Scoped Public Knowledge Search (Never Exposes Restricted Organizer Docs) ---
  router.get(
    '/knowledge/search',
    rateLimitMiddleware(voiceRateLimiter, 30, 'Knowledge search rate limit exceeded. Please wait briefly.', 10),
    asyncHandler(async (req: Request, res: Response) => {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 300) : '';
      const journeyCode = typeof req.query.journeyCode === 'string' ? req.query.journeyCode.trim() : undefined;
      if (!q) {
        return res.status(400).json(buildApiError(400, 'Bad Request', 'Query parameter q is required.', req.path));
      }
      const hits = await knowledgeRetrievalService.retrieve({
        callerScope: 'PUBLIC_OPEN',
        journeyCode,
        queryText: q,
        limit: Math.min(10, Math.max(1, Number(req.query.limit || 5) || 5)),
      });
      return res.json({
        results: knowledgeRetrievalService.toCitations(hits),
        note: 'Restricted organizer documents are excluded from public open search and accessible only inside authorized sessions.',
      });
    }),
  );

  // --- Admin Endpoints (Strict Organizer Lifecycle & Pack Ingestion) ---
  router.post(
    '/admin/journeys',
    asyncHandler(async (req: Request, res: Response) => {
      if (!isAdminRequest(req)) {
        return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
      }
      const created = await journeyRegistryService.registerDraftJourney({
        config: req.body?.config,
        titleEn: String(req.body?.titleEn || ''),
        titleHi: String(req.body?.titleHi || ''),
        titlePa: typeof req.body?.titlePa === 'string' ? req.body.titlePa : undefined,
        descriptionEn: String(req.body?.descriptionEn || ''),
        descriptionHi: String(req.body?.descriptionHi || ''),
        isPubliclyDiscoverable: Boolean(req.body?.isPubliclyDiscoverable),
      });
      if (!created.ok) {
        return res.status(400).json(buildApiError(400, 'Validation Failed', created.errors.join('; '), req.path));
      }
      return res.status(201).json({ journey: created.journey });
    }),
  );

  router.patch(
    '/admin/journeys/:code/:version/lifecycle',
    asyncHandler(async (req: Request, res: Response) => {
      if (!isAdminRequest(req)) {
        return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
      }
      const nextStatus = String(req.body?.nextStatus || '').trim().toUpperCase() as LifecycleStatus;
      const result = await journeyRegistryService.transitionLifecycle(
        String(req.params.code || ''),
        String(req.params.version || ''),
        nextStatus,
        req.user?.email || 'ADMIN_KEY',
      );
      if (!result.ok) {
        return res.status(400).json(buildApiError(400, 'Lifecycle Error', result.error, req.path));
      }
      return res.json({ journey: result.journey });
    }),
  );

  router.post(
    '/admin/knowledge/packs',
    asyncHandler(async (req: Request, res: Response) => {
      if (!isAdminRequest(req)) {
        return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
      }
      const packScope = String(req.body?.packScope || 'ORGANIZER_APPROVED') as PackScope;
      const created = await knowledgeIngestionService.createDraftPack({
        journeyCode: String(req.body?.journeyCode || ''),
        packVersion: String(req.body?.packVersion || ''),
        packScope,
        isPubliclySearchable: Boolean(req.body?.isPubliclySearchable),
      });
      if (!created.ok) {
        return res.status(409).json(buildApiError(409, 'Pack Conflict', created.error, req.path));
      }
      return res.status(201).json({ pack: created.pack });
    }),
  );

  router.post(
    '/admin/knowledge/packs/:packId/documents',
    docUpload.single('file'),
    asyncHandler(async (req: Request, res: Response) => {
      if (!isAdminRequest(req)) {
        return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
      }
      const packId = Number(req.params.packId);
      if (!Number.isFinite(packId)) {
        return res.status(400).json(buildApiError(400, 'Bad Request', 'Valid packId required.', req.path));
      }
      const ingested = await knowledgeIngestionService.ingestDocumentIntoDraftPack({
        packId,
        sourceId: String(req.body?.sourceId || ''),
        documentTitle: String(req.body?.documentTitle || ''),
        version: String(req.body?.version || '1.0'),
        publicationDate: String(req.body?.publicationDate || new Date().toISOString().slice(0, 10)),
        mimeType: req.file?.mimetype || String(req.body?.mimeType || 'text/plain'),
        isRestricted: req.body?.isRestricted !== undefined ? Boolean(req.body.isRestricted) : true,
        uploadedBy: req.user?.email || 'ADMIN_KEY',
        rawText: typeof req.body?.rawText === 'string' ? req.body.rawText : undefined,
        buffer: req.file?.buffer,
        sections: Array.isArray(req.body?.sections) ? req.body.sections : undefined,
        language: typeof req.body?.language === 'string' ? req.body.language : 'en',
      });
      if (!ingested.ok) {
        return res.status(400).json(buildApiError(400, 'Ingestion Error', ingested.error, req.path));
      }
      return res.status(201).json({ document: ingested.document, chunksInserted: ingested.chunksInserted });
    }),
  );

  router.patch(
    '/admin/knowledge/packs/:packId/lifecycle',
    asyncHandler(async (req: Request, res: Response) => {
      if (!isAdminRequest(req)) {
        return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
      }
      const packId = Number(req.params.packId);
      const nextStatus = String(req.body?.nextStatus || '').trim().toUpperCase() as LifecycleStatus;
      const resTransition = await knowledgeIngestionService.transitionPackLifecycle(
        packId,
        nextStatus,
        req.user?.email || 'ADMIN_KEY',
      );
      if (!resTransition.ok) {
        return res.status(400).json(buildApiError(400, 'Lifecycle Error', resTransition.error, req.path));
      }
      return res.json({ pack: resTransition.pack });
    }),
  );

  router.post(
    '/admin/retention/purge',
    asyncHandler(async (req: Request, res: Response) => {
      if (!isAdminRequest(req)) {
        return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
      }
      const summary = await serviceOrchestrator.purgeExpiredRecords();
      return res.json(summary);
    }),
  );

  // --- Admin Evaluation Harness Endpoints ---
  router.post(
    '/admin/eval/run',
    asyncHandler(async (req: Request, res: Response) => {
      if (!isAdminRequest(req)) {
        return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
      }

      const splitRaw = String(req.body?.datasetSplit || 'HELD_OUT').toUpperCase();
      const datasetSplit: DatasetSplit =
        splitRaw === 'DEV' || splitRaw === 'HELD_OUT' || splitRaw === 'ALL' ? splitRaw : 'HELD_OUT';
      const execRaw = String(req.body?.executionType || 'MOCKED_INTEGRATION').toUpperCase();
      const executionType: EvalExecutionType =
        execRaw === 'LIVE_PROVIDER' ? 'LIVE_PROVIDER' : 'MOCKED_INTEGRATION';
      const modeRaw = String(req.body?.mode || 'NAVIGATOR').toUpperCase();
      const mode: EvalMode = modeRaw === 'BASELINE_FAQ' ? 'BASELINE_FAQ' : 'NAVIGATOR';

      if (
        executionType === 'LIVE_PROVIDER' &&
        (!ENV.GEMINI_API_KEY || !ENV.GEMINI_NLU_MODEL || !ENV.GEMINI_EXPLANATION_MODEL)
      ) {
        return res.status(503).json(
          buildApiError(
            503,
            'AI_UNCONFIGURED',
            'Live provider evaluation requires GEMINI_API_KEY, GEMINI_NLU_MODEL, and GEMINI_EXPLANATION_MODEL.',
            req.path,
          ),
        );
      }

      const run = await runServiceEvaluation({
        datasetSplit,
        executionType,
        mode,
        journeyCode: typeof req.body?.journeyCode === 'string' ? req.body.journeyCode : undefined,
        packVersion: typeof req.body?.packVersion === 'string' ? req.body.packVersion : undefined,
        persist: true,
      });
      return res.status(201).json({ run });
    }),
  );

  router.get(
    '/admin/eval/runs',
    asyncHandler(async (req: Request, res: Response) => {
      if (!isAdminRequest(req)) {
        return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
      }
      const runs = await listEvalRuns(Math.min(50, Math.max(1, Number(req.query.limit || 20) || 20)));
      return res.json({ runs });
    }),
  );

  router.get(
    '/admin/ai-usage',
    asyncHandler(async (req: Request, res: Response) => {
      if (!isAdminRequest(req)) {
        return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
      }
      const usage = await getGeminiBudgetStatus();
      return res.json({ usage });
    }),
  );

  return router;
}
