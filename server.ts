import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { createApp } from './server/app.ts';
import { ENV } from './server/config/env.ts';
import { buildApiError } from './server/middleware/security.ts';
import { marketRepository } from './server/repositories/marketRepository.ts';

async function startServer() {
  const app = createApp();
  let viteServer: { middlewares: express.RequestHandler; close: () => Promise<void> } | null = null;
  let syncIntervalHandle: ReturnType<typeof setInterval> | null = null;

  // Non-blocking warm-up sync of official Agmarknet data if DATA_GOV_IN_API_KEY is configured
  if (ENV.DATA_GOV_IN_API_KEY) {
    marketRepository.syncFromAgmarknet('STARTUP_SYNC').catch(() => {});

    if (ENV.MANDI_DATA_SCHEDULE_ENABLED) {
      // Incremental refresh every 6 hours while server is alive
      syncIntervalHandle = setInterval(() => {
        marketRepository.syncFromAgmarknet('SCHEDULED_INTERVAL').catch(() => {});
      }, 6 * 60 * 60 * 1000);
    }
  }

  if (!ENV.IS_PROD) {
    // Dev SW self-cleanup so Vite source files are never stale-cached
    app.get('/sw.js', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(`
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.map((name) => caches.delete(name))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.claim())
  );
});
`);
    });

    // WebSocket-free /@vite/client shim for AI Studio HMR-disabled proxy environment
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) { document.head.removeChild(style); sheetsMap.delete(id); }
}
export function createHotContext() {
  return { data: {}, accept() {}, acceptExports() {}, dispose() {}, prune() {}, decline() {}, invalidate() {}, on() {}, off() {}, send() {} };
}
export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const [pathname, searchAndHash = ''] = url.split('?');
  const [search = '', hash = ''] = searchAndHash.split('#');
  return pathname + '?' + queryToInject + (search ? '&' + search : '') + (hash ? '#' + hash : '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    for (const key of ['VITE_API_BASE_URL', 'VITE_BACKEND_PROXY_TARGET'] as const) {
      const val = process.env[key];
      if (val && /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0):8080\/?$/i.test(val.trim())) {
        delete process.env[key];
      }
    }

    const viteReady = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        root: ENV.FRONTEND_DIR,
        configFile: path.resolve(ENV.FRONTEND_DIR, 'vite.config.ts'),
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
        },
        appType: 'spa',
      });
      viteServer = vite;
      return vite;
    })();

    viteReady.catch((err) => {
      console.error('[MandiSaathi] Vite initialization failed:', err);
    });

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/') || req.path === '/actuator/health') {
        return next();
      }
      try {
        const vite = await viteReady;
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    app.use(
      '/assets',
      express.static(path.resolve(ENV.FRONTEND_DIST, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(
      express.static(ENV.FRONTEND_DIST, {
        dotfiles: 'allow',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) return next();
      const indexHtml = path.resolve(ENV.FRONTEND_DIST, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        return res.sendFile(indexHtml);
      }
      return res.status(404).send('Frontend build not found. Run npm run build first.');
    });
  }

  // Centralized Express error boundary (zero stack-trace leakage)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json(buildApiError(status, 'Upload Error', err.message, req.path));
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json(buildApiError(400, 'Bad Request', 'Invalid JSON request payload.', req.path));
    }
    console.error('[MandiSaathi] Unhandled server error:', err);
    return res
      .status(500)
      .json(buildApiError(500, 'Internal Server Error', 'An unexpected server error occurred.', req.path));
  });

  const httpServer = app.listen(ENV.PORT, ENV.HOST, () => {
    console.log(
      `[MandiSaathi] Canonical Node.js server listening on http://${ENV.HOST}:${ENV.PORT} (${
        ENV.IS_PROD ? 'production' : 'development'
      })`,
    );
  });

  const shutdown = () => {
    if (syncIntervalHandle) clearInterval(syncIntervalHandle);
    httpServer.close(() => {
      if (viteServer) {
        viteServer.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('[MandiSaathi] Server startup failure:', err);
  process.exit(1);
});
