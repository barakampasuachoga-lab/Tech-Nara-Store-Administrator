import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

const RUNTIME_JWT_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  return process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : RUNTIME_JWT_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: 'Customer' | 'Admin';
  name: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64');
}

export function signAccessToken(payload: Omit<JwtPayload, 'iat' | 'exp'>, ttlSeconds = 900): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JwtPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${header}.${body}`;
  const sig = base64UrlEncode(crypto.createHmac('sha256', getJwtSecret()).update(data).digest());
  return `${data}.${sig}`;
}

export function verifyAccessToken(token: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expectedSig = base64UrlEncode(crypto.createHmac('sha256', getJwtSecret()).update(data).digest());
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(body).toString('utf8')) as JwtPayload;
    if (!parsed.sub || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setRefreshCookie(res: Response, token: string, maxAgeMs = 7 * 24 * 60 * 60 * 1000): void {
  const maxAgeSec = Math.floor(maxAgeMs / 1000);
  const cookieValue = `tn_refresh=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.append('Set-Cookie', cookieValue);
}

export function clearRefreshCookie(res: Response): void {
  const cookieValue = `tn_refresh=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.append('Set-Cookie', cookieValue);
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(40).toString('hex');
}

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
  guestId?: string;
}

export function extractBearerUser(req: AuthenticatedRequest): JwtPayload | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return verifyAccessToken(token);
}

export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const user = extractBearerUser(req);
  if (user) {
    req.user = user;
  }
  const guestHeader = req.headers['x-guest-id'];
  if (typeof guestHeader === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(guestHeader)) {
    req.guestId = guestHeader;
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = extractBearerUser(req);
  if (!user) {
    res.status(401).json({
      success: false,
      message: 'Authentication required. Please sign in to continue.',
      data: null,
      errors: null,
    });
    return;
  }
  req.user = user;
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: 'Authentication required.',
      data: null,
      errors: null,
    });
    return;
  }
  if (req.user.role !== 'Admin') {
    res.status(403).json({
      success: false,
      message: 'Administrator privileges are required for this action.',
      data: null,
      errors: null,
    });
    return;
  }
  next();
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const current = rateBuckets.get(key);
    if (!current || current.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (current.count >= maxRequests) {
      res.status(429).json({
        success: false,
        message: 'Too many requests. Please wait a moment and try again.',
        data: null,
        errors: null,
      });
      return;
    }
    current.count += 1;
    next();
  };
}

export function verifyOriginForMutations(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  // Allow M-Pesa webhook callback from Safaricom or sandbox
  if (req.path === '/api/v1/payments/mpesa/callback') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  const hasCustomHeader = Boolean(req.headers['x-requested-with'] || req.headers.authorization);
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host && !hasCustomHeader) {
        res.status(403).json({
          success: false,
          message: 'Cross-origin mutation blocked.',
          data: null,
          errors: null,
        });
        return;
      }
    } catch {
      res.status(403).json({
        success: false,
        message: 'Invalid request origin.',
        data: null,
        errors: null,
      });
      return;
    }
  }
  next();
}
