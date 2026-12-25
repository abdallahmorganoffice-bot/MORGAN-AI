import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { hasPermission } from '../src/shared/engine';
import type { AuditLogRecord, PublicUser, SecurityEventRecord, UserRecord } from '../src/shared/types';
import type { DatabaseAdapter } from './adapters/types';

// In-memory signing key fallback (never hardcoded literal secret, never written to disk).
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export interface SessionPayload {
  userId: string;
  role: UserRecord['role'];
  sv: number;
  exp: number;
}

export function createSessionToken(user: Pick<UserRecord, 'id' | 'role' | 'sessionVersion'>): string {
  const payload: SessionPayload = {
    userId: user.id,
    role: user.role,
    sv: user.sessionVersion ?? 1,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf-8');
  const expBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!payload.userId || !payload.role || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function toPublicUser(user: UserRecord): PublicUser {
  const { passwordHash: _omit, ...rest } = user;
  return rest;
}

export function appendAuditLog(
  db: DatabaseAdapter,
  entry: Omit<AuditLogRecord, 'id' | 'timestamp'>,
): void {
  db.mutate((state) => {
    state.auditLogs.unshift({
      ...entry,
      id: `aud_${crypto.randomBytes(8).toString('hex')}`,
      timestamp: new Date().toISOString(),
    });
    if (state.auditLogs.length > 500) {
      state.auditLogs = state.auditLogs.slice(0, 500);
    }
  });
}

export function hashIpAddress(rawIp?: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(String(rawIp || 'unknown'))
    .digest('hex')
    .slice(0, 12);
}

export function maskEmail(email?: string): string {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export function hashSecretCode(code: string): string {
  const salt = crypto.randomBytes(12).toString('hex');
  const digest = crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
  return `sha256:${salt}:${digest}`;
}

export function verifySecretCode(code: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('sha256:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const candidateBuf = crypto.createHash('sha256').update(`${salt}:${code}`).digest();
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (candidateBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(candidateBuf, originalBuf);
}

export function appendSecurityEvent(
  db: DatabaseAdapter,
  entry: Omit<SecurityEventRecord, 'id' | 'timestamp'>,
): void {
  db.mutate((state) => {
    if (!Array.isArray(state.securityEvents)) state.securityEvents = [];
    state.securityEvents.unshift({
      ...entry,
      id: `sec_${crypto.randomBytes(8).toString('hex')}`,
      timestamp: new Date().toISOString(),
    });
    if (state.securityEvents.length > 500) {
      state.securityEvents = state.securityEvents.slice(0, 500);
    }
    if (entry.userId) {
      const target = state.users.find((u) => u.id === entry.userId);
      if (target) target.lastSecurityEventAt = new Date().toISOString();
    }
  });
}

// Lightweight sliding-window rate limiter per IP + route bucket.
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function createRateLimiter(options: { windowMs: number; maxRequests: number; bucket: string }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.bucket}:${ip}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || now > existing.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }
    if (existing.count >= options.maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
        retryAfterMs: existing.resetAt - now,
      });
      return;
    }
    existing.count += 1;
    next();
  };
}

export interface AuthedRequest extends Request {
  authUser?: PublicUser;
}

export function attachOptionalAuth(db: DatabaseAdapter) {
  return (req: AuthedRequest, _res: Response, next: NextFunction): void => {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const token = header.slice('Bearer '.length).trim();
      const payload = verifySessionToken(token);
      if (payload) {
        const user = db.read().users.find((u) => u.id === payload.userId);
        const tokenVersion = payload.sv ?? 1;
        const userVersion = user?.sessionVersion ?? 1;
        if (user && user.accountStatus !== 'SUSPENDED' && tokenVersion === userVersion) {
          req.authUser = toPublicUser(user);
        }
      }
    }
    next();
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  next();
}

export function requirePermission(permission: string) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!hasPermission(req.authUser.role, permission)) {
      res.status(403).json({ error: `Forbidden: missing permission '${permission}'.` });
      return;
    }
    next();
  };
}

export function makeReferralCode(name: string): string {
  const prefix = (name || 'MRG').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'MRG';
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}
