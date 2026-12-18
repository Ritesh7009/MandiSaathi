import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ENV } from '../config/env.ts';

export function buildApiError(
  status: number,
  error: string,
  message: string,
  reqPath: string,
  extra?: Record<string, unknown>,
) {
  return {
    status,
    error,
    message,
    path: reqPath,
    timestamp: new Date().toISOString(),
    ...(extra || {}),
  };
}

export function normalizeClientIp(req: Request): string {
  const raw = (req.ip || req.socket?.remoteAddress || '127.0.0.1').trim();
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

export class SlidingMinuteRateLimiter {
  private buckets = new Map<string, number>();

  constructor(private readonly maxEntries = 2000) {}

  consume(key: string, maxPerMinute: number): { allowed: boolean; remaining: number } {
    const currentMinute = Math.floor(Date.now() / 60000);
    if (this.buckets.size > this.maxEntries) {
      const suffix = `:${currentMinute}`;
      for (const k of this.buckets.keys()) {
        if (!k.endsWith(suffix)) {
          this.buckets.delete(k);
        }
      }
    }
    const bucketKey = `${key}:${currentMinute}`;
    const count = (this.buckets.get(bucketKey) || 0) + 1;
    this.buckets.set(bucketKey, count);
    return {
      allowed: count <= maxPerMinute,
      remaining: Math.max(0, maxPerMinute - count),
    };
  }
}

export const voiceRateLimiter = new SlidingMinuteRateLimiter();
export const complaintRateLimiter = new SlidingMinuteRateLimiter();
export const syncRateLimiter = new SlidingMinuteRateLimiter();
export const watchlistRateLimiter = new SlidingMinuteRateLimiter();

export function rateLimitMiddleware(
  limiter: SlidingMinuteRateLimiter,
  maxPerMinute: number,
  message: string,
  retryAfterSec = 30,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = normalizeClientIp(req);
    const { allowed } = limiter.consume(`${req.path}:${ip}`, maxPerMinute);
    if (!allowed) {
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json(buildApiError(429, 'Too Many Requests', message, req.path));
    }
    return next();
  };
}

export function hashSha256(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function maskPhoneNumber(phone: string | null): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  if (trimmed.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

export function sanitizeHeaderString(value: unknown, maxLen = 120): string {
  return String(value ?? '')
    .replace(/[\r\n\0]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function getConfiguredAdminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminRequest(req: Request): boolean {
  // Check verified Firebase authenticated admin user
  const adminEmails = getConfiguredAdminEmails();
  if (req.user?.email && adminEmails.has(req.user.email.toLowerCase())) {
    return true;
  }
  const configured = ENV.ADMIN_API_KEY;
  if (!configured) return false;
  const provided = req.header('X-Admin-Key')?.trim() || '';
  if (!provided || provided.length !== configured.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configured));
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self), geolocation=()');

  // Allow AI Studio iframe & Firebase auth popup while keeping strict CSP script boundaries
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.googleusercontent.com",
    "media-src 'self' data: blob:",
    "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://firebaseinstallations.googleapis.com",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
    "worker-src 'self'",
  ].join('; ');
  res.setHeader('Content-Security-Policy', csp);
  next();
}

export function corsMiddleware(req: Request, res: Response, next: NextFunction) {
  const origin = req.header('Origin');
  if (origin) {
    const reqHost = req.header('X-Forwarded-Host') || req.header('Host') || '';
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = '';
    }
    const isSameHost = Boolean(originHost && reqHost && originHost === reqHost);
    const isAllowlisted = ENV.CORS_ALLOWED_ORIGINS.includes(origin);
    const isDevLocal =
      !ENV.IS_PROD &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

    if (isSameHost || isAllowlisted || isDevLocal) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Admin-Key, X-Tracking-Token, X-Watchlist-Key, X-Requested-With, Idempotency-Key',
      );
      res.setHeader('Access-Control-Max-Age', '600');
    } else if (req.method === 'OPTIONS') {
      return res.status(403).json(buildApiError(403, 'Forbidden', 'Origin not allowed by CORS policy.', req.path));
    }
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
}
