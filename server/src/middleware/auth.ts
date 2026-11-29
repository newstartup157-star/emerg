import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

export type UserRole = 'buyer' | 'shopkeeper' | 'admin';

export interface AuthUser {
  id: string;
  phone: string;
  email?: string | null;
  name: string;
  role: UserRole;
  preferred_language: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const ACCESS_COOKIE_NAME = 'vk_access';
export const REFRESH_COOKIE_NAME = 'vk_refresh';

export function signToken(user: AuthUser, expiresIn: '2h' | '7d' = '2h'): string {
  return jwt.sign(user, config.jwtSecret, { expiresIn });
}

export function hashOtp(otp: string): string {
  return crypto.createHash('sha256').update(otp).digest('hex');
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function extractAccessToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[ACCESS_COOKIE_NAME]) {
    return cookies[ACCESS_COOKIE_NAME];
  }
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7);
  }
  return null;
}

export function createSessionAndSetCookies(
  db: DatabaseSync,
  res: Response,
  user: AuthUser,
  rememberMe = true
): string {
  const accessToken = signToken(user, '2h');
  const rawRefresh = crypto.randomBytes(32).toString('hex');
  const refreshHash = hashToken(rawRefresh);
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  db.prepare(
    'INSERT INTO sessions (id, user_id, refresh_token_hash, remember_me, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), user.id, refreshHash, rememberMe ? 1 : 0, expiresAt);

  const isProd = config.nodeEnv === 'production';
  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 2 * 60 * 60 * 1000,
    path: '/',
  });
  res.cookie(REFRESH_COOKIE_NAME, rawRefresh, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: ttlMs,
    path: '/',
  });

  return accessToken;
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE_NAME, { path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Authentication required. Please log in with OTP.',
      error_hi: 'कृपया जारी रखने के लिए OTP से लॉगिन करें।',
      code: 'UNAUTHENTICATED',
    });
    return;
  }
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as AuthUser;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({
      error: 'Session expired. Please refresh or log in again.',
      error_hi: 'आपका सत्र समाप्त हो गया है। कृपया फिर से लॉगिन करें।',
      code: 'TOKEN_EXPIRED',
    });
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractAccessToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, config.jwtSecret) as AuthUser;
    } catch {
      // ignore invalid optional token
    }
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Authentication required',
        error_hi: 'कृपया लॉगिन करें।',
        code: 'UNAUTHENTICATED',
      });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. This portal/API is restricted to ${roles.join(' or ')} accounts.`,
        error_hi: `अनुमति नहीं है। यह पेज केवल ${roles.includes('buyer') ? 'खरीदार (Buyer)' : 'दुकानदार (Shopkeeper)'} खातों के लिए है।`,
        code: 'FORBIDDEN_ROLE',
        current_role: req.user.role,
        required_roles: roles,
      });
      return;
    }
    next();
  };
}
