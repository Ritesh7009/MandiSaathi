/**
 * MandiSaathi Progressive Web App Service Worker
 * Provides offline shell, asset caching, resilient offline fallback,
 * and explicitly excludes auth, watchlist, notifications, grievances, and voice endpoints.
 */

const CACHE_NAME = 'mandisaathi-core-v7';
const API_CACHE_NAME = 'mandisaathi-api-v7';

const STATIC_PRECACHE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/favicon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_PRECACHE);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const currentCaches = [CACHE_NAME, API_CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (!currentCaches.includes(cacheName)) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET') {
    return;
  }

  if (
    url.origin === self.location.origin && (
      url.pathname.startsWith('/src/') ||
      url.pathname.startsWith('/@vite/') ||
      url.pathname.startsWith('/@fs/') ||
      url.pathname.startsWith('/node_modules/')
    )
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone));
          }
          return response;
        })
        .catch(async () => {
          const cachedResponse = await caches.match('/index.html');
          if (cachedResponse) {
            return cachedResponse;
          }
          return new Response(
            '<!DOCTYPE html><html><head><meta charset="utf-8"><title>MandiSaathi Offline</title></head><body style="font-family:sans-serif;text-align:center;padding:40px;background:#F4F7F5;color:#0D1F17;"><h2>MandiSaathi Offline</h2><p>You are currently offline. Saved APMC prices remain viewable once synced.</p></body></html>',
            { headers: { 'Content-Type': 'text/html' } }
          );
        })
    );
    return;
  }

  const isStaticAsset =
    (url.origin === self.location.origin && (
      url.pathname.startsWith('/assets/') ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.woff2')
    )) ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com';

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          fetch(request).then((networkResponse) => {
            if (networkResponse.ok) {
              caches.open(CACHE_NAME).then((cache) => cache.put(request, networkResponse));
            }
          }).catch(() => {});
          return cachedResponse;
        }

        return fetch(request).then((networkResponse) => {
          if (networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  const isAllowlistedPublicApi =
    url.pathname.startsWith('/api/v1/commodities') ||
    url.pathname.startsWith('/api/v1/mandis') ||
    url.pathname.startsWith('/api/v1/prices') ||
    url.pathname.startsWith('/api/v1/schemes') ||
    url.pathname.startsWith('/api/v1/languages') ||
    url.pathname === '/api/v1/service/journeys';

  const isExcludedFromCache =
    url.pathname.startsWith('/api/v1/auth') ||
    url.pathname.startsWith('/api/v1/watchlist') ||
    url.pathname.startsWith('/api/v1/notifications') ||
    url.pathname.startsWith('/api/v1/weather') ||
    url.pathname.startsWith('/api/v1/complaints') ||
    url.pathname.startsWith('/api/v1/voice') ||
    url.pathname.startsWith('/api/v1/service/sessions') ||
    url.pathname.startsWith('/api/v1/service/cases') ||
    url.pathname.startsWith('/api/v1/service/admin') ||
    url.pathname.startsWith('/api/v1/service/knowledge') ||
    url.pathname.startsWith('/api/v1/health') ||
    url.pathname.startsWith('/actuator') ||
    url.pathname.startsWith('/api/v1/prices/sync') ||
    url.searchParams.get('includeDemo') === 'true' ||
    request.headers.has('Authorization') ||
    request.headers.has('X-Admin-Key') ||
    request.headers.has('X-Tracking-Token');

  if (isAllowlistedPublicApi && !isExcludedFromCache) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(API_CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) {
            return cached;
          }
          return new Response(
            JSON.stringify({ error: 'Network unavailable. Offline mode active.' }),
            { status: 503, headers: { 'Content-Type': 'application/json' } }
          );
        })
    );
    return;
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
