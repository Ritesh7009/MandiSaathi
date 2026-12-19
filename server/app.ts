import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import { db, isDatabaseConfigured } from '../src/db/index.ts';
import { users as usersTable } from '../src/db/schema.ts';
import { optionalAuth, requireAuth } from '../src/middleware/auth.ts';
import { createServiceRouter } from './routes/serviceRoutes.ts';
import { ENV } from './config/env.ts';
import { getGeminiBudgetStatus } from './integrations/geminiClient.ts';
import {
  LANGUAGE_SUPPORT_MATRIX,
  isGnaniConfigured,
  synthesizeWithGnani,
  transcribeWithGnani,
} from './integrations/gnaniClient.ts';
import { WEATHER_DISTRICTS, fetchDistrictWeather } from './integrations/weatherClient.ts';
import {
  buildApiError,
  complaintRateLimiter,
  corsMiddleware,
  isAdminRequest,
  rateLimitMiddleware,
  sanitizeHeaderString,
  securityHeadersMiddleware,
  syncRateLimiter,
  voiceRateLimiter,
  watchlistRateLimiter,
} from './middleware/security.ts';
import { marketRepository } from './repositories/marketRepository.ts';
import {
  ALLOWED_COMPLAINT_STATUSES,
  complaintService,
  type ComplaintStatus,
} from './services/complaintService.ts';
import { calculateSellingReturn, compareMarkets } from './services/comparisonService.ts';
import { buildVoiceResponse } from './services/voiceService.ts';
import { watchlistService } from './services/watchlistService.ts';
import type { ProvenanceType } from './types.ts';

const ALLOWED_AUDIO_MIME_PREFIXES = ['audio/', 'video/webm', 'application/octet-stream'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB max audio payload
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    if (!mime || ALLOWED_AUDIO_MIME_PREFIXES.some((p) => mime.startsWith(p))) {
      cb(null, true);
    } else {
      cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'audio'));
    }
  },
});

function resolveWatchlistOwnerKey(req: Request): string {
  if (req.user?.uid) {
    return `uid:${req.user.uid}`;
  }
  const clientKey = sanitizeHeaderString(req.header('X-Watchlist-Key'), 80).replace(/[^a-zA-Z0-9_-]/g, '');
  if (clientKey.length >= 12) {
    return `client:${clientKey}`;
  }
  return `guest:${crypto.createHash('sha256').update(req.ip || '127.0.0.1').digest('hex').slice(0, 24)}`;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(securityHeadersMiddleware);
  app.use(corsMiddleware);
  app.use(cookieParser());
  app.use(express.json({ limit: '512kb' }));
  app.use(optionalAuth);

  // --- Health & Capability Disclosure ---
  app.get(['/api/v1/health', '/actuator/health'], async (_req: Request, res: Response) => {
    const dbConfigured = isDatabaseConfigured();
    const agmarknetConfigured = Boolean(ENV.DATA_GOV_IN_API_KEY);
    const gnaniConfigured = isGnaniConfigured();
    const lastSyncAt = await marketRepository.getLatestSuccessfulSyncAt();
    const officialCount = await marketRepository.countOfficialFilings();

    res.json({
      status: dbConfigured ? 'UP' : 'DEGRADED',
      timestamp: new Date().toISOString(),
      version: '2.0.0-prod',
      environment: ENV.IS_PROD ? 'production' : 'development',
      services: {
        database: {
          status: dbConfigured ? 'UP' : 'FALLBACK_MEMORY',
          type: dbConfigured ? 'Cloud SQL PostgreSQL (Drizzle)' : 'In-Memory Runtime Store',
        },
        gnaniVoice: {
          status: gnaniConfigured ? 'CONFIGURED' : 'UNCONFIGURED',
          prismaStt: gnaniConfigured ? 'ENABLED' : 'REQUIRES_GNANI_API_KEY',
          timbreTts: gnaniConfigured ? 'ENABLED' : 'BROWSER_SPEECH_FALLBACK',
        },
        mandiDataSource: {
          status: agmarknetConfigured ? 'CONFIGURED' : 'UNCONFIGURED',
          source: 'Agmarknet / data.gov.in',
          officialRecordCount: officialCount,
          lastSuccessfulSyncAt: lastSyncAt,
        },
        weather: {
          status: 'UP',
          source: 'Open-Meteo / ECMWF (Server Proxy)',
        },
        serviceNavigator: {
          enabled: ENV.SERVICE_NAVIGATOR_ENABLED,
          allowDevDemoJourney: ENV.SERVICE_ALLOW_DEV_DEMO_JOURNEY,
          geminiNluConfigured: Boolean(ENV.GEMINI_API_KEY && ENV.GEMINI_NLU_MODEL),
          deterministicNluFallbackReady: true,
          aiBudget: await getGeminiBudgetStatus(),
        },
      },
    });
  });

  app.get('/api/v1/languages/support', (_req: Request, res: Response) => {
    res.json(LANGUAGE_SUPPORT_MATRIX);
  });

  // --- Authenticated Farmer Session Sync (PostgreSQL users table) ---
  app.post('/api/v1/auth/session', requireAuth, async (req: Request, res: Response) => {
    const uid = req.user!.uid;
    const email = req.user!.email || `${uid}@firebase.user`;
    const displayName =
      typeof req.body?.displayName === 'string'
        ? req.body.displayName.trim().slice(0, 120)
        : req.user!.name || null;
    const preferredLanguage =
      typeof req.body?.preferredLanguage === 'string' && LANGUAGE_SUPPORT_MATRIX[req.body.preferredLanguage.slice(0, 2)]
        ? req.body.preferredLanguage.slice(0, 2)
        : 'hi';

    if (isDatabaseConfigured()) {
      const [user] = await db
        .insert(usersTable)
        .values({
          uid,
          email,
          displayName,
          preferredLanguage,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: usersTable.uid,
          set: {
            email,
            ...(displayName ? { displayName } : {}),
            preferredLanguage,
            updatedAt: new Date(),
          },
        })
        .returning({
          uid: usersTable.uid,
          email: usersTable.email,
          displayName: usersTable.displayName,
          preferredLanguage: usersTable.preferredLanguage,
        });
      return res.json({ authenticated: true, user });
    }

    return res.json({
      authenticated: true,
      user: { uid, email, displayName, preferredLanguage },
    });
  });

  // --- Commodities & Mandis Catalog ---
  app.get('/api/v1/commodities', async (req: Request, res: Response) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const list = await marketRepository.listCommodities(category);
    res.json(list);
  });

  app.get('/api/v1/commodities/:code', async (req: Request, res: Response) => {
    const found = await marketRepository.getCommodityByCode(String(req.params.code || ''));
    if (!found) {
      return res.status(404).json(buildApiError(404, 'Not Found', `Commodity not found: ${req.params.code}`, req.path));
    }
    return res.json(found);
  });

  app.get('/api/v1/mandis', async (req: Request, res: Response) => {
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const list = await marketRepository.listMandis(state, search);
    res.json(list);
  });

  app.get('/api/v1/mandis/:code', async (req: Request, res: Response) => {
    const found = await marketRepository.getMandiByCode(String(req.params.code || ''));
    if (!found) {
      return res.status(404).json(buildApiError(404, 'Not Found', `Mandi not found: ${req.params.code}`, req.path));
    }
    return res.json(found);
  });

  // --- Market Prices, Varieties, Canonical Comparison & Calculator ---
  app.get('/api/v1/prices', async (req: Request, res: Response) => {
    const rawProv = typeof req.query.provenanceType === 'string' ? req.query.provenanceType.trim().toUpperCase() : '';
    const provenanceType: ProvenanceType | '' =
      rawProv === 'OFFICIAL_INGESTION' || rawProv === 'HISTORICAL_VERIFIED' || rawProv === 'DEMO_REFERENCE'
        ? rawProv
        : '';

    const includeDemo = req.query.includeDemo === 'true' || provenanceType === 'DEMO_REFERENCE';

    const list = await marketRepository.listPrices({
      commodityCode: typeof req.query.commodityCode === 'string' ? req.query.commodityCode : undefined,
      mandiCode: typeof req.query.mandiCode === 'string' ? req.query.mandiCode : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      district: typeof req.query.district === 'string' ? req.query.district : undefined,
      variety: typeof req.query.variety === 'string' ? req.query.variety : undefined,
      unit: typeof req.query.unit === 'string' ? req.query.unit : undefined,
      priceDate: typeof req.query.priceDate === 'string' ? req.query.priceDate : undefined,
      provenanceType,
      includeDemo,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });

    const page = Math.max(0, Number(req.query.page || 0) || 0);
    const size = Math.min(200, Math.max(1, Number(req.query.size || 50) || 50));
    const start = page * size;

    const lastSynced = await marketRepository.getLatestSuccessfulSyncAt();
    res.setHeader('X-Total-Count', String(list.length));
    if (lastSynced) res.setHeader('X-Last-Synced-At', lastSynced);
    res.json(list.slice(start, start + size));
  });

  app.get('/api/v1/prices/varieties', async (req: Request, res: Response) => {
    const commodityCode = typeof req.query.commodityCode === 'string' ? req.query.commodityCode.trim() : '';
    if (!commodityCode) {
      return res.json([]);
    }
    const varieties = await marketRepository.listVarieties(commodityCode);
    return res.json(varieties);
  });

  app.post('/api/v1/prices/compare', async (req: Request, res: Response) => {
    const commodityCode = String(req.body?.commodityCode || '').trim().toUpperCase();
    if (!commodityCode) {
      return res.status(400).json(buildApiError(400, 'Bad Request', 'commodityCode is required.', req.path));
    }
    const result = await compareMarkets({
      commodityCode,
      mandiCodes: Array.isArray(req.body?.mandiCodes) ? req.body.mandiCodes : [],
      variety: typeof req.body?.variety === 'string' ? req.body.variety : undefined,
      unit: typeof req.body?.unit === 'string' ? req.body.unit : undefined,
    });
    if (!result) {
      return res.status(404).json(buildApiError(404, 'Not Found', `Commodity not found: ${commodityCode}`, req.path));
    }
    return res.json(result);
  });

  app.post('/api/v1/prices/calculate', (req: Request, res: Response) => {
    const estimatedSellingPricePerQtl = Number(req.body?.estimatedSellingPricePerQtl);
    const quantityQtl = Number(req.body?.quantityQtl);
    if (!Number.isFinite(quantityQtl) || quantityQtl <= 0 || !Number.isFinite(estimatedSellingPricePerQtl) || estimatedSellingPricePerQtl <= 0) {
      return res
        .status(400)
        .json(buildApiError(400, 'Bad Request', 'Positive quantityQtl and estimatedSellingPricePerQtl are required.', req.path));
    }

    const result = calculateSellingReturn({
      quantityQtl,
      distanceKm: Number(req.body?.distanceKm || 0),
      transportRatePerQtl: req.body?.transportRatePerQtl !== undefined ? Number(req.body.transportRatePerQtl) : undefined,
      transportRatePerKm: req.body?.transportRatePerKm !== undefined ? Number(req.body.transportRatePerKm) : undefined,
      loadingPerQtl: Number(req.body?.loadingPerQtl || 0),
      unloadingPerQtl: Number(req.body?.unloadingPerQtl || 0),
      marketFeePercent: Number(req.body?.marketFeePercent || 0),
      estimatedSellingPricePerQtl,
      comparisonPricePerQtl: req.body?.comparisonPricePerQtl !== undefined ? Number(req.body.comparisonPricePerQtl) : undefined,
    });
    return res.json(result);
  });

  app.post(
    '/api/v1/prices/sync',
    rateLimitMiddleware(syncRateLimiter, 6, 'Sync rate limit exceeded. Please wait before syncing again.', 60),
    async (req: Request, res: Response) => {
      const triggeredBy = isAdminRequest(req) ? 'ADMIN_MANUAL_SYNC' : 'USER_REFRESH';
      const run = await marketRepository.syncFromAgmarknet(triggeredBy);

      // Trigger alert evaluations in background when official prices sync cleanly
      if (run.status !== 'FAILED') {
        const ownerKey = resolveWatchlistOwnerKey(req);
        marketRepository
          .listPrices({ includeDemo: false })
          .then((prices) => watchlistService.evaluatePriceAlerts(ownerKey, prices))
          .catch(() => {});
      }

      return res.status(run.status === 'FAILED' && !ENV.DATA_GOV_IN_API_KEY ? 503 : 200).json({
        totalFetched: run.totalFetched,
        insertedCount: run.insertedCount,
        updatedCount: run.updatedCount,
        skippedCount: run.skippedCount,
        status: run.status,
        message: run.message,
        errorDetails: run.errorDetails,
        timestamp: run.completedAt || run.startedAt,
      });
    },
  );

  app.get('/api/v1/prices/sync/status', async (_req: Request, res: Response) => {
    const recentRuns = await marketRepository.listIngestionRuns(10);
    const lastSuccessfulSyncAt = await marketRepository.getLatestSuccessfulSyncAt();
    const officialRecordCount = await marketRepository.countOfficialFilings();

    res.json({
      scheduleEnabled: ENV.MANDI_DATA_SCHEDULE_ENABLED,
      cron: ENV.MANDI_DATA_CRON,
      zone: ENV.MANDI_DATA_ZONE,
      isRunning: marketRepository.isSyncRunning(),
      upstreamStatus: ENV.DATA_GOV_IN_API_KEY ? 'CONFIGURED' : 'UNCONFIGURED',
      officialRecordCount,
      lastSuccessfulSyncAt,
      latestRun: recentRuns[0] || null,
      recentRuns,
    });
  });

  // --- Agricultural Weather (Open-Meteo Server Proxy) ---
  app.get('/api/v1/weather', async (req: Request, res: Response) => {
    const district = typeof req.query.district === 'string' && req.query.district.trim() ? req.query.district.trim() : 'Ludhiana';
    const weather = await fetchDistrictWeather(district);
    res.json({
      ...weather,
      availableDistricts: WEATHER_DISTRICTS.map((d) => ({ key: d.key, label: d.label, state: d.state })),
    });
  });

  // --- Government Welfare Schemes ---
  app.get('/api/v1/schemes', async (req: Request, res: Response) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const list = await marketRepository.listSchemes(category, search);
    res.json(list);
  });

  app.get('/api/v1/schemes/:code', async (req: Request, res: Response) => {
    const found = await marketRepository.getSchemeByCode(String(req.params.code || ''));
    if (!found) {
      return res.status(404).json(buildApiError(404, 'Not Found', `Scheme not found: ${req.params.code}`, req.path));
    }
    return res.json(found);
  });

  // --- Persistent Watchlist & Alerts ---
  app.get('/api/v1/watchlist', async (req: Request, res: Response) => {
    const ownerKey = resolveWatchlistOwnerKey(req);
    const state = await watchlistService.getOrInit(ownerKey);
    res.json(state);
  });

  app.put(
    '/api/v1/watchlist',
    rateLimitMiddleware(watchlistRateLimiter, 30, 'Too many watchlist updates. Please slow down.', 15),
    async (req: Request, res: Response) => {
      const ownerKey = resolveWatchlistOwnerKey(req);
      const updated = await watchlistService.save(ownerKey, {
        userUid: req.user?.uid || null,
        savedCrops: Array.isArray(req.body?.savedCrops) ? req.body.savedCrops : undefined,
        savedMandis: Array.isArray(req.body?.savedMandis) ? req.body.savedMandis : undefined,
        preferredDistrict: req.body?.preferredDistrict !== undefined ? req.body.preferredDistrict : undefined,
        alertsEnabled: req.body?.alertsEnabled !== undefined ? Boolean(req.body.alertsEnabled) : undefined,
        alertFrequency: typeof req.body?.alertFrequency === 'string' ? req.body.alertFrequency : undefined,
        percentageChangeThreshold:
          req.body?.percentageChangeThreshold !== undefined ? Number(req.body.percentageChangeThreshold) : undefined,
        notificationPermission:
          req.body?.notificationPermission === 'granted' ||
          req.body?.notificationPermission === 'denied' ||
          req.body?.notificationPermission === 'default'
            ? req.body.notificationPermission
            : undefined,
      });

      let triggeredNotifications: unknown[] = [];
      if (updated.alertsEnabled && updated.notificationPermission === 'granted') {
        const officialPrices = await marketRepository.listPrices({ includeDemo: false });
        triggeredNotifications = await watchlistService.evaluatePriceAlerts(ownerKey, officialPrices);
      }

      return res.json({ ...updated, triggeredNotifications });
    },
  );

  app.delete('/api/v1/watchlist/alerts', async (req: Request, res: Response) => {
    const ownerKey = resolveWatchlistOwnerKey(req);
    const updated = await watchlistService.unsubscribeAlerts(ownerKey);
    res.json(updated);
  });

  app.get('/api/v1/notifications', async (req: Request, res: Response) => {
    const ownerKey = resolveWatchlistOwnerKey(req);
    const events = await watchlistService.listNotifications(ownerKey);
    res.json(events);
  });

  app.post('/api/v1/notifications/:id/ack', async (req: Request, res: Response) => {
    const ownerKey = resolveWatchlistOwnerKey(req);
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json(buildApiError(400, 'Bad Request', 'Valid notification id required.', req.path));
    }
    const ok = await watchlistService.acknowledgeNotification(ownerKey, id);
    if (!ok) {
      return res.status(404).json(buildApiError(404, 'Not Found', 'Notification not found.', req.path));
    }
    return res.json({ acknowledged: true, id });
  });

  // --- Grievance Management (PostgreSQL + Hash-Verified Tracking + Retention/Deletion) ---
  app.post(
    '/api/v1/complaints',
    rateLimitMiddleware(complaintRateLimiter, 10, 'Too many complaint submissions. Please wait a minute.', 60),
    async (req: Request, res: Response) => {
      const category = String(req.body?.category || '').trim();
      const description = String(req.body?.description || '').trim();
      const state = String(req.body?.state || '').trim();
      const district = String(req.body?.district || '').trim();
      const mandiCode = req.body?.mandiCode ? String(req.body.mandiCode).trim().toUpperCase() : null;
      const farmerName = req.body?.farmerName ? String(req.body.farmerName).trim() : null;
      const farmerPhone = req.body?.farmerPhone ? String(req.body.farmerPhone).trim() : null;

      if (!category || !state || !district) {
        return res.status(400).json(buildApiError(400, 'Bad Request', 'Category, state, and district are required.', req.path));
      }
      if (description.length < 10 || description.length > 2000) {
        return res
          .status(400)
          .json(buildApiError(400, 'Bad Request', 'Description must be between 10 and 2000 characters.', req.path));
      }
      if (farmerPhone && !/^[0-9+\-\s()]{8,20}$/.test(farmerPhone)) {
        return res.status(400).json(buildApiError(400, 'Bad Request', 'Please provide a valid phone number.', req.path));
      }

      const result = await complaintService.createComplaint({
        category,
        description,
        state,
        district,
        mandiCode,
        farmerName,
        farmerPhone,
      });
      if (!result.ok) {
        return res.status(result.status).json(buildApiError(result.status, 'Conflict', result.message, req.path));
      }
      return res.status(201).json(result.complaint);
    },
  );

  app.get('/api/v1/complaints', async (req: Request, res: Response) => {
    if (!isAdminRequest(req)) {
      return res
        .status(403)
        .json(buildApiError(403, 'Forbidden', 'Administrative authorization required to view complaint registry.', req.path));
    }
    const list = await complaintService.listAllAdmin();
    return res.json(list);
  });

  app.get('/api/v1/complaints/:ref', async (req: Request, res: Response) => {
    const admin = isAdminRequest(req);
    const trackingToken = req.header('X-Tracking-Token')?.trim() || '';

    if (!admin && !trackingToken) {
      return res
        .status(403)
        .json(buildApiError(403, 'Forbidden', 'X-Tracking-Token header is required to view complaint details.', req.path));
    }

    const found = await complaintService.getByReference(String(req.params.ref || '').trim(), {
      isAdmin: admin,
      trackingToken,
    });
    if (!found) {
      return res
        .status(404)
        .json(buildApiError(404, 'Not Found', 'Complaint not found with the provided reference and tracking credential.', req.path));
    }
    return res.json(found);
  });

  app.patch('/api/v1/complaints/:ref/status', async (req: Request, res: Response) => {
    if (!isAdminRequest(req)) {
      return res
        .status(403)
        .json(buildApiError(403, 'Forbidden', 'Administrative authorization required to update complaint status.', req.path));
    }
    const statusRaw = String(req.body?.status || '').trim().toUpperCase();
    const note = String(req.body?.note || '').trim();
    if (!ALLOWED_COMPLAINT_STATUSES.includes(statusRaw as ComplaintStatus)) {
      return res
        .status(400)
        .json(
          buildApiError(
            400,
            'Bad Request',
            `Invalid status. Allowed values: ${ALLOWED_COMPLAINT_STATUSES.join(', ')}`,
            req.path,
          ),
        );
    }
    if (note.length < 3) {
      return res.status(400).json(buildApiError(400, 'Bad Request', 'Status update note is required.', req.path));
    }

    const updated = await complaintService.updateStatusAdmin(
      String(req.params.ref || '').trim(),
      statusRaw as ComplaintStatus,
      note,
      req.user?.email || 'ADMIN_KEY',
    );
    if (!updated) {
      return res.status(404).json(buildApiError(404, 'Not Found', 'Complaint reference not found.', req.path));
    }
    return res.json(updated);
  });

  app.delete('/api/v1/complaints/:ref', async (req: Request, res: Response) => {
    const admin = isAdminRequest(req);
    const trackingToken = req.header('X-Tracking-Token')?.trim() || '';
    if (!admin && !trackingToken) {
      return res
        .status(403)
        .json(buildApiError(403, 'Forbidden', 'X-Tracking-Token header required to erase your complaint record.', req.path));
    }
    const deleted = await complaintService.deleteComplaint(String(req.params.ref || '').trim(), {
      isAdmin: admin,
      trackingToken,
    });
    if (!deleted) {
      return res.status(404).json(buildApiError(404, 'Not Found', 'Complaint reference or credential mismatch.', req.path));
    }
    return res.json({ deleted: true, referenceNumber: req.params.ref });
  });

  // --- AI Voice Assistant (Strict Real Speech Only, Zero Sample Question Fallbacks) ---
  app.post(
    '/api/v1/voice/query',
    rateLimitMiddleware(voiceRateLimiter, 30, 'Voice query rate limit exceeded. Please wait a few seconds.', 10),
    async (req: Request, res: Response) => {
      const started = Date.now();
      const queryText = String(req.body?.queryText || '').trim();
      const language = typeof req.body?.language === 'string' ? req.body.language : 'hi';
      if (!queryText) {
        return res.status(400).json(buildApiError(400, 'Bad Request', 'queryText is required.', req.path));
      }
      if (queryText.length > 500) {
        return res.status(400).json(buildApiError(400, 'Bad Request', 'queryText must be 500 characters or fewer.', req.path));
      }

      const payload = await buildVoiceResponse(queryText, language, started);
      if (isGnaniConfigured()) {
        const tts = await synthesizeWithGnani(payload.responseText, payload.detectedLanguage);
        if (tts.audioBase64) {
          payload.audioBase64 = tts.audioBase64;
          payload.isLiveGnaniConnected = true;
          payload.engineNotice = 'Gnani Timbre TTS synthesized audio response';
        } else if (tts.error) {
          payload.engineNotice = `Cloud TTS unavailable (${tts.error}); browser text-to-speech fallback ready`;
        }
      }
      return res.json(payload);
    },
  );

  // Rate-limit BEFORE multer upload so malicious flood traffic never buffers into RAM
  app.post(
    '/api/v1/voice/audio',
    rateLimitMiddleware(voiceRateLimiter, 15, 'Voice audio rate limit exceeded. Please wait before speaking again.', 15),
    upload.single('audio'),
    async (req: Request, res: Response) => {
      const started = Date.now();
      const language = typeof req.body?.language === 'string' ? req.body.language : 'hi-IN';

      if (!isGnaniConfigured()) {
        return res.status(503).json({
          transcript: '',
          detectedLanguage: LANGUAGE_SUPPORT_MATRIX[language.slice(0, 2).toLowerCase()]?.bcp47 || 'hi-IN',
          responseText: 'Live cloud speech recognition is unavailable because the server speech key is not configured. Please use the text input box below.',
          responseTextHi: 'क्लाउड वॉयस पहचान सेवा वर्तमान में सर्वर पर उपलब्ध नहीं है। कृपया नीचे टेक्स्ट बॉक्स में लिखकर पूछें।',
          responseTextPa: 'ਕਲਾਊਡ ਆਵਾਜ਼ ਪਛਾਣ ਸੇਵਾ ਫਿਲਹਾਲ ਸਰਵਰ ਤੇ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਹੇਠਾਂ ਲਿਖ ਕੇ ਪੁੱਛੋ।',
          audioBase64: null,
          isLiveGnaniConnected: false,
          engineNotice: 'Speech transcription service not configured on server (GNANI_API_KEY missing). Use text input instead.',
          relatedQueries: [],
          statusCode: 503,
          errorCode: 'SPEECH_SERVICE_UNAVAILABLE',
          backendLatencyMs: Date.now() - started,
        });
      }

      if (!req.file?.buffer || req.file.buffer.length === 0) {
        return res.status(400).json({
          transcript: '',
          detectedLanguage: LANGUAGE_SUPPORT_MATRIX[language.slice(0, 2).toLowerCase()]?.bcp47 || 'hi-IN',
          responseText: 'Audio recording payload is empty. Please speak clearly into your microphone and try again.',
          responseTextHi: 'ऑडियो रिकॉर्डिंग खाली है। कृपया माइक के पास स्पष्ट बोलकर पुनः प्रयास करें।',
          responseTextPa: 'ਆਡੀਓ ਰਿਕਾਰਡਿੰਗ ਖਾਲੀ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਸਾਫ਼ ਬੋਲ ਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
          audioBase64: null,
          isLiveGnaniConnected: true,
          engineNotice: 'Empty audio recording.',
          relatedQueries: [],
          statusCode: 400,
          errorCode: 'EMPTY_AUDIO',
          backendLatencyMs: Date.now() - started,
        });
      }

      const abortController = new AbortController();
      res.on('close', () => {
        if (!res.writableFinished) {
          abortController.abort();
        }
      });

      const stt = await transcribeWithGnani(
        req.file.buffer,
        req.file.originalname || 'recording.wav',
        req.file.mimetype || 'audio/wav',
        language,
        abortController.signal,
      );

      if (!stt.ok) {
        const httpStatus = stt.statusCode >= 400 ? stt.statusCode : 502;
        return res.status(httpStatus).json({
          transcript: '',
          detectedLanguage: stt.detectedLanguage,
          responseText: stt.errorMessage || 'Could not transcribe audio recording. Please try speaking again or type your question.',
          responseTextHi: 'आपकी आवाज़ पहचानी नहीं जा सकी। कृपया शांत स्थान से दोबारा बोलें या लिखकर पूछें।',
          responseTextPa: 'ਤੁਹਾਡੀ ਆਵਾਜ਼ ਸਮਝ ਨਹੀਂ ਆਈ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਬੋਲੋ ਜਾਂ ਲਿਖ ਕੇ ਪੁੱਛੋ।',
          audioBase64: null,
          isLiveGnaniConnected: true,
          engineNotice: stt.errorMessage || 'Speech recognition failed.',
          relatedQueries: [],
          sttLatencyMs: stt.sttLatencyMs,
          statusCode: httpStatus,
          errorCode: stt.errorCode || 'STT_FAILED',
          backendLatencyMs: Date.now() - started,
        });
      }

      const payload = await buildVoiceResponse(stt.transcript, stt.detectedLanguage, started);
      payload.sttLatencyMs = stt.sttLatencyMs;
      payload.detectedLanguage = stt.detectedLanguage;
      payload.isLiveGnaniConnected = true;

      const tts = await synthesizeWithGnani(payload.responseText, stt.detectedLanguage);
      if (tts.audioBase64) {
        payload.audioBase64 = tts.audioBase64;
        payload.engineNotice = 'Gnani Prisma STT + Timbre TTS connected';
      } else if (tts.error) {
        payload.engineNotice = `Gnani Prisma STT connected (Cloud TTS unavailable: ${tts.error}; text & browser audio ready)`;
      }

      return res.json(payload);
    },
  );

  // --- EY Techathon 7.0 PS1: Citizen Service Navigator (Feature-Flagged) ---
  app.use('/api/v1/service', createServiceRouter());

  // Explicit JSON 404 for unknown API endpoints
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json(buildApiError(404, 'Not Found', `API route not found: ${req.originalUrl}`, req.originalUrl));
  });

  // WebCmd / WebMCP / LLM discovery routes
  const discoveryRoot = ENV.IS_PROD ? ENV.FRONTEND_DIST : path.resolve(ENV.FRONTEND_DIR, 'public');
  const discoveryMap: Record<string, { relPath: string; contentType: string }> = {
    '/.well-known/webcmd.json': { relPath: '.well-known/webcmd.json', contentType: 'application/json; charset=utf-8' },
    '/.well-known/webmcp.json': { relPath: '.well-known/webmcp.json', contentType: 'application/json; charset=utf-8' },
    '/llms.txt': { relPath: 'llms.txt', contentType: 'text/plain; charset=utf-8' },
    '/sitemap.md': { relPath: 'sitemap.md', contentType: 'text/markdown; charset=utf-8' },
    '/sitemap.xml': { relPath: 'sitemap.xml', contentType: 'application/xml; charset=utf-8' },
    '/robots.txt': { relPath: 'robots.txt', contentType: 'text/plain; charset=utf-8' },
  };

  for (const [routePath, meta] of Object.entries(discoveryMap)) {
    app.get(routePath, (_req: Request, res: Response, next: NextFunction) => {
      const candidate = path.resolve(discoveryRoot, meta.relPath);
      if (fs.existsSync(candidate)) {
        res.setHeader('Content-Type', meta.contentType);
        res.setHeader('Cache-Control', 'public, max-age=300');
        return res.sendFile(candidate);
      }
      const fallback = path.resolve(ENV.FRONTEND_DIR, 'public', meta.relPath);
      if (fs.existsSync(fallback)) {
        res.setHeader('Content-Type', meta.contentType);
        res.setHeader('Cache-Control', 'public, max-age=300');
        return res.sendFile(fallback);
      }
      return next();
    });
  }

  // Global sanitized JSON error handler (never leaks raw stack traces)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    if (err instanceof multer.MulterError) {
      return res
        .status(400)
        .json(buildApiError(400, 'UPLOAD_ERROR', err.message || 'Invalid uploaded file.', req.path));
    }
    const errObj = err as { type?: string; status?: number; message?: string };
    if (errObj?.type === 'entity.parse.failed') {
      return res
        .status(400)
        .json(buildApiError(400, 'INVALID_JSON', 'Malformed JSON request payload.', req.path));
    }
    const status = typeof errObj?.status === 'number' && errObj.status >= 400 ? errObj.status : 500;
    return res
      .status(status)
      .json(buildApiError(status, 'INTERNAL_ERROR', 'Unexpected server error while processing request.', req.path));
  });

  return app;
}
