import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ENV } from '../config/env.ts';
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

  // --- Journey Discovery ---
  router.get('/journeys', async (_req: Request, res: Response) => {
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
  });

  // --- Session Creation & Listing ---
  router.post(
    '/sessions',
    rateLimitMiddleware(voiceRateLimiter, 15, 'Too many service session starts. Please wait briefly.', 30),
    async (req: Request, res: Response) => {
      const journeyCode = typeof req.body?.journeyCode === 'string' ? req.body.journeyCode.trim() : undefined;
      const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'hi';

      const created = await serviceOrchestrator.createSession({
        journeyCode,
        language,
        userUid: req.user?.uid ?? null,
      });
      if (!created.ok) {
        return res.status(created.status).json(buildApiError(created.status, created.code, created.message, req.path));
      }

      setServiceSessionCookie(req, res, created.cookieValue);
      return res.status(201).json({ snapshot: created.snapshot });
    },
  );

  router.get('/sessions', async (req: Request, res: Response) => {
    if (!req.user?.uid) {
      return res
        .status(401)
        .json(buildApiError(401, 'Unauthorized', 'Sign in to list your saved service sessions.', req.path));
    }
    const list = await serviceOrchestrator.listUserSessions(req.user.uid);
    return res.json({ sessions: list });
  });

  router.get('/sessions/:id', async (req: Request, res: Response) => {
    const result = await serviceOrchestrator.getSessionSnapshot({
      sessionPublicId: String(req.params.id || '').trim(),
      presentedCookie: extractPresentedServiceCookie(req),
      userUid: req.user?.uid ?? null,
    });
    if (!result.ok) {
      return res.status(result.status).json(buildApiError(result.status, result.code, result.message, req.path));
    }
    return res.json({ snapshot: result.snapshot });
  });

  // --- Voice Draft (RAM-only Gnani STT, NEVER bypasses confirmation) ---
  router.post(
    '/sessions/:id/turns/voice',
    rateLimitMiddleware(voiceRateLimiter, 20, 'Voice rate limit exceeded. Please wait briefly.', 15),
    audioUpload.single('audio'),
    async (req: Request, res: Response) => {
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
    },
  );

  // --- Confirmed Conversational Turn ---
  router.post('/sessions/:id/turns/message', async (req: Request, res: Response) => {
    const sessionPublicId = String(req.params.id || '').trim();
    if (!checkSessionTurnRateLimit(sessionPublicId, req.path, res)) return;

    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const language = typeof req.body?.language === 'string' ? req.body.language : undefined;
    const expectedVersion =
      typeof req.body?.expectedVersion === 'number' ? req.body.expectedVersion : undefined;
    const idempotencyKey = req.header('Idempotency-Key')?.trim() || undefined;
    const confirmedByUser = Boolean(req.body?.confirmedByUser);
    const providerConfidence =
      typeof req.body?.providerConfidence === 'number' ? req.body.providerConfidence : null;
    const generateTts = Boolean(req.body?.generateTts);

    const result = await serviceOrchestrator.processConfirmedMessage({
      sessionPublicId,
      presentedCookie: extractPresentedServiceCookie(req),
      userUid: req.user?.uid ?? null,
      text,
      language,
      expectedVersion,
      idempotencyKey,
      confirmedByUser,
      providerConfidence,
      generateTts,
    });

    if (!result.ok) {
      return res.status(result.status).json({
        ...buildApiError(result.status, result.code, result.message, req.path),
        ...(result.snapshot ? { snapshot: result.snapshot } : {}),
      });
    }
    return res.status(result.status).json(result.body);
  });

  // --- Deterministic Structured Fact Update / Correction ---
  router.patch('/sessions/:id/facts', async (req: Request, res: Response) => {
    const sessionPublicId = String(req.params.id || '').trim();
    if (!checkSessionTurnRateLimit(sessionPublicId, req.path, res)) return;

    const updates =
      req.body?.updates && typeof req.body.updates === 'object' && !Array.isArray(req.body.updates)
        ? (req.body.updates as Record<string, unknown>)
        : {};
    if (Object.keys(updates).length === 0) {
      return res.status(400).json(buildApiError(400, 'Bad Request', 'updates object is required.', req.path));
    }

    const expectedVersion =
      typeof req.body?.expectedVersion === 'number' ? req.body.expectedVersion : undefined;
    const idempotencyKey = req.header('Idempotency-Key')?.trim() || undefined;

    const result = await serviceOrchestrator.patchFacts({
      sessionPublicId,
      presentedCookie: extractPresentedServiceCookie(req),
      userUid: req.user?.uid ?? null,
      updates,
      expectedVersion,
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
  });

  // --- Final Citizen Confirmation & Case File Generation ---
  router.post('/sessions/:id/confirm', async (req: Request, res: Response) => {
    const sessionPublicId = String(req.params.id || '').trim();
    if (!checkSessionTurnRateLimit(sessionPublicId, req.path, res)) return;

    const expectedVersion =
      typeof req.body?.expectedVersion === 'number' ? req.body.expectedVersion : undefined;
    const idempotencyKey = req.header('Idempotency-Key')?.trim() || undefined;

    const result = await serviceOrchestrator.confirmAndGenerateCaseFile({
      sessionPublicId,
      presentedCookie: extractPresentedServiceCookie(req),
      userUid: req.user?.uid ?? null,
      expectedVersion,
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
  });

  // --- Citizen-Ready Referral Summary / Escalation ---
  router.post('/sessions/:id/escalate', async (req: Request, res: Response) => {
    const sessionPublicId = String(req.params.id || '').trim();
    if (!checkSessionTurnRateLimit(sessionPublicId, req.path, res)) return;

    const triggerReason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Citizen requested human helpdesk / CSC referral summary';
    const citizenNote = typeof req.body?.citizenNote === 'string' ? req.body.citizenNote : null;
    const expectedVersion =
      typeof req.body?.expectedVersion === 'number' ? req.body.expectedVersion : undefined;

    const result = await serviceOrchestrator.createEscalation({
      sessionPublicId,
      presentedCookie: extractPresentedServiceCookie(req),
      userUid: req.user?.uid ?? null,
      triggerReason,
      citizenNote,
      expectedVersion,
    });

    if (!result.ok) {
      return res.status(result.status).json(buildApiError(result.status, result.code, result.message, req.path));
    }
    return res.status(result.status).json({
      referral: result.referral,
      snapshot: result.snapshot,
    });
  });

  // --- Credential Revocation & Permanent Privacy Erasure ---
  router.post('/sessions/:id/revoke', async (req: Request, res: Response) => {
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
  });

  router.delete('/sessions/:id', async (req: Request, res: Response) => {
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
  });

  // --- Case File Retrieval (JSON or Printable HTML) ---
  router.get('/cases/:caseRef', async (req: Request, res: Response) => {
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
  });

  // --- Strictly Scoped Public Knowledge Search (Never Exposes Restricted Organizer Docs) ---
  router.get('/knowledge/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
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
  });

  // --- Admin Endpoints (Strict Organizer Lifecycle & Pack Ingestion) ---
  router.post('/admin/journeys', async (req: Request, res: Response) => {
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
  });

  router.patch('/admin/journeys/:code/:version/lifecycle', async (req: Request, res: Response) => {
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
  });

  router.post('/admin/knowledge/packs', async (req: Request, res: Response) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
    }
    const packScope = (String(req.body?.packScope || 'ORGANIZER_APPROVED') as PackScope);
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
  });

  router.post(
    '/admin/knowledge/packs/:packId/documents',
    docUpload.single('file'),
    async (req: Request, res: Response) => {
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
    },
  );

  router.patch('/admin/knowledge/packs/:packId/lifecycle', async (req: Request, res: Response) => {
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
  });

  router.post('/admin/retention/purge', async (req: Request, res: Response) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
    }
    const summary = await serviceOrchestrator.purgeExpiredRecords();
    return res.json(summary);
  });

  // --- Admin Evaluation Harness Endpoints ---
  router.post('/admin/eval/run', async (req: Request, res: Response) => {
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
  });

  router.get('/admin/eval/runs', async (req: Request, res: Response) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json(buildApiError(403, 'Forbidden', 'Admin authorization required.', req.path));
    }
    const runs = await listEvalRuns(Math.min(50, Math.max(1, Number(req.query.limit || 20) || 20)));
    return res.json({ runs });
  });

  return router;
}
