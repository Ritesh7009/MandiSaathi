import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ENV } from '../config/env.ts';
import {
  SlidingMinuteRateLimiter,
  buildApiError,
  hashSha256,
} from '../middleware/security.ts';

export const SERVICE_SESSION_COOKIE_NAME = 'ms_svc_sess';

export const perSessionTurnRateLimiter = new SlidingMinuteRateLimiter(5000);

export function createSessionCredential(sessionPublicId: string): {
  cookieValue: string;
  credentialHash: string;
} {
  const secret = crypto.randomBytes(24).toString('hex');
  const cookieValue = `${sessionPublicId}.${secret}`;
  const credentialHash = hashSha256(
    ENV.SERVICE_COOKIE_SECRET ? `${ENV.SERVICE_COOKIE_SECRET}:${cookieValue}` : cookieValue,
  );
  return { cookieValue, credentialHash };
}

export function hashPresentedSessionCredential(cookieValue: string): string {
  return hashSha256(
    ENV.SERVICE_COOKIE_SECRET ? `${ENV.SERVICE_COOKIE_SECRET}:${cookieValue}` : cookieValue,
  );
}

export function setServiceSessionCookie(req: Request, res: Response, cookieValue: string): void {
  const isHttps =
    req.secure ||
    req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() === 'https' ||
    ENV.IS_PROD;

  res.cookie(SERVICE_SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    path: '/api/v1/service',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    maxAge: ENV.SERVICE_SESSION_TTL_HOURS * 3600 * 1000,
  });
}

export function clearServiceSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase() === 'https' ||
    ENV.IS_PROD;

  res.clearCookie(SERVICE_SESSION_COOKIE_NAME, {
    httpOnly: true,
    path: '/api/v1/service',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
  });
}

export function extractPresentedServiceCookie(req: Request): string {
  const raw = req.cookies?.[SERVICE_SESSION_COOKIE_NAME];
  return typeof raw === 'string' ? raw.trim() : '';
}

export function verifyServiceSessionCredential(
  presentedCookieValue: string,
  storedCredentialHash: string,
): boolean {
  if (!presentedCookieValue || !storedCredentialHash) return false;
  const candidateHash = hashPresentedSessionCredential(presentedCookieValue);
  const a = Buffer.from(candidateHash, 'utf8');
  const b = Buffer.from(storedCredentialHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * CSRF protection for cookie-authenticated service mutations.
 * Requires either Firebase Bearer token OR explicit custom request header `X-Requested-With: MandiSaathi`
 * plus Origin/Host sanity check.
 */
export function serviceCsrfGuard(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }

  const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  const customHeader = req.header('X-Requested-With')?.trim();
  if (!hasBearer && customHeader !== 'MandiSaathi') {
    return res
      .status(403)
      .json(
        buildApiError(
          403,
          'Forbidden',
          'Missing CSRF protection header (X-Requested-With: MandiSaathi).',
          req.path,
        ),
      );
  }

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
    const isDevLocal = !ENV.IS_PROD && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
    if (!isSameHost && !isAllowlisted && !isDevLocal) {
      return res
        .status(403)
        .json(buildApiError(403, 'Forbidden', 'CSRF origin check failed.', req.path));
    }
  }

  return next();
}
