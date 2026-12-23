import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 10;

function getEnvAdminPassword(): string {
  const raw = (process.env.ADMIN_PASSWORD ?? '').trim();
  if (
    raw.length >= 2 &&
    ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))
  ) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

// Signing key prefers SESSION_SECRET, then derives deterministically from ADMIN_PASSWORD
// so sessions stay valid across Cloud Run instances and container restarts.
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  const envPass = getEnvAdminPassword();
  if (envPass.length > 0) {
    return crypto
      .createHmac('sha256', 'art-adherence-session-key-v1')
      .update(envPass, 'utf8')
      .digest('hex');
  }
  return EPHEMERAL_SECRET;
}

interface StoredHash {
  salt: string;
  hash: string;
}

// Ephemeral in-memory hash for first-run setup when ADMIN_PASSWORD is not yet set in environment
let claimedAdminHash: StoredHash | null = null;
const revokedTokenIds = new Set<string>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function getAuthMode(): 'env' | 'claimed' | 'unset' {
  if (getEnvAdminPassword().length > 0) return 'env';
  if (claimedAdminHash) return 'claimed';
  return 'unset';
}

function hashPassword(password: string, saltHex?: string): StoredHash {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function safeEqualStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function verifyPassword(candidate: string): boolean {
  const envPass = getEnvAdminPassword();
  // Configured environment passcode always overrides any claimed fallback hash
  if (envPass.length > 0) {
    return safeEqualStrings(candidate, envPass);
  }
  if (!claimedAdminHash) return false;
  const derived = crypto.scryptSync(candidate, claimedAdminHash.salt, 64);
  const stored = Buffer.from(claimedAdminHash.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signSessionToken(): string {
  const payload = {
    role: 'admin',
    jti: crypto.randomBytes(16).toString('hex'),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(token: string): { valid: boolean; jti?: string } {
  if (!token || typeof token !== 'string') return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };

  const [encodedPayload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false };
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (
      payload?.role !== 'admin' ||
      typeof payload?.exp !== 'number' ||
      typeof payload?.jti !== 'string'
    ) {
      return { valid: false };
    }
    if (Date.now() > payload.exp) return { valid: false };
    if (revokedTokenIds.has(payload.jti)) return { valid: false };
    return { valid: true, jti: payload.jti };
  } catch {
    return { valid: false };
  }
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX_ATTEMPTS;
}

function clearRateLimit(clientKey: string): void {
  loginAttempts.delete(clientKey);
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!verified.valid) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Prevent proxies or CDNs from caching auth status or verification responses
  app.use('/api/admin', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.get('/api/admin/status', (req: Request, res: Response) => {
    const mode = getAuthMode();
    const token = extractBearerToken(req);
    const verified = verifySessionToken(token);
    res.json({
      configured: mode !== 'unset',
      mode,
      authenticated: verified.valid,
    });
  });

  // One-time first-run bootstrap route (locks automatically once configured via env or claimed hash)
  app.post('/api/admin/setup', (req: Request, res: Response) => {
    const mode = getAuthMode();
    if (mode !== 'unset') {
      res.status(409).json({ error: 'Admin password is already configured.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : password;

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    claimedAdminHash = hashPassword(password);
    const token = signSessionToken();
    res.status(201).json({ token, mode: 'claimed' });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientKey)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes.' });
      return;
    }

    const mode = getAuthMode();
    if (mode === 'unset') {
      res.status(409).json({ error: 'Admin password has not been set up yet.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || password.length > 128 || !verifyPassword(password)) {
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }

    clearRateLimit(clientKey);
    const token = signSessionToken();
    res.json({ token, mode });
  });

  app.get('/api/admin/verify', requireAdmin, (_req: Request, res: Response) => {
    res.json({ authenticated: true, mode: getAuthMode() });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const verified = verifySessionToken(token);
    if (verified.valid && verified.jti) {
      revokedTokenIds.add(verified.jti);
    }
    res.json({ ok: true });
  });

  // Catch unknown /api routes cleanly
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distPath = path.resolve(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  if (isProduction && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
