import { Router } from 'express';
import { z } from 'zod';
import { db, uid, nowIso, recordAuditLog, createNotification } from '../db.ts';
import {
  hashPassword,
  verifyPassword,
  sha256,
  signAccessToken,
  generateOpaqueToken,
  setRefreshCookie,
  clearRefreshCookie,
  requireAuth,
  rateLimit,
  type AuthenticatedRequest,
} from '../security.ts';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  phone: z.string().trim().min(9, 'Phone number is required').max(24).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const adminBootstrapSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8, 'Administrator password must be at least 8 characters').max(128),
});

function mergeGuestCartIntoUser(guestId: string | undefined, userId: string): void {
  if (!guestId) return;
  const guestCart = db.prepare(`SELECT id FROM carts WHERE guest_id = ?`).get(guestId) as { id: string } | undefined;
  if (!guestCart) return;

  let userCart = db.prepare(`SELECT id FROM carts WHERE user_id = ?`).get(userId) as { id: string } | undefined;
  if (!userCart) {
    const newId = uid();
    const ts = nowIso();
    db.prepare(`INSERT INTO carts (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)`).run(newId, userId, ts, ts);
    userCart = { id: newId };
  }

  const guestItems = db
    .prepare(`SELECT product_id, quantity FROM cart_items WHERE cart_id = ?`)
    .all(guestCart.id) as { product_id: string; quantity: number }[];

  const upsertItem = db.prepare(
    `INSERT INTO cart_items (id, cart_id, product_id, quantity, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(cart_id, product_id) DO UPDATE SET quantity = cart_items.quantity + excluded.quantity, updated_at = excluded.updated_at`
  );

  const ts = nowIso();
  for (const item of guestItems) {
    const prod = db.prepare(`SELECT stock_quantity, status FROM products WHERE id = ? AND deleted_at IS NULL`).get(item.product_id) as
      | { stock_quantity: number; status: string }
      | undefined;
    if (prod && prod.status === 'Active' && prod.stock_quantity > 0) {
      upsertItem.run(uid(), userCart.id, item.product_id, Math.min(item.quantity, prod.stock_quantity), ts, ts);
    }
  }
  db.prepare(`DELETE FROM carts WHERE id = ?`).run(guestCart.id);
}

function issueSession(res: any, user: { id: string; email: string; name: string; role: 'Customer' | 'Admin' }): string {
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
  });

  const rawRefresh = generateOpaqueToken();
  const refreshHash = sha256(rawRefresh);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run(uid(), user.id, refreshHash, expiresAt, nowIso());

  setRefreshCookie(res, rawRefresh);
  return accessToken;
}

authRouter.get('/admin-bootstrap-status', (_req, res) => {
  const existingAdmin = db.prepare(`SELECT id FROM users WHERE role = 'Admin' LIMIT 1`).get();
  const envConfigured = Boolean(process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.trim().length >= 8);
  res.json({
    success: true,
    message: 'Admin bootstrap status retrieved',
    data: {
      needsSetup: !existingAdmin && !envConfigured,
    },
    errors: null,
  });
});

authRouter.post('/admin-bootstrap', rateLimit(10, 60_000), (req: AuthenticatedRequest, res) => {
  const existingAdmin = db.prepare(`SELECT id FROM users WHERE role = 'Admin' LIMIT 1`).get();
  const envConfigured = Boolean(process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.trim().length >= 8);
  if (existingAdmin || envConfigured) {
    res.status(409).json({
      success: false,
      message: 'Administrator account has already been configured.',
      data: null,
      errors: null,
    });
    return;
  }

  const parsed = adminBootstrapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      data: null,
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { name, email, password } = parsed.data;
  const emailExists = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (emailExists) {
    res.status(409).json({
      success: false,
      message: 'An account with this email already exists.',
      data: null,
      errors: { email: ['Email is already registered'] },
    });
    return;
  }

  const ts = nowIso();
  const adminId = uid();

  const tx = db.transaction(() => {
    const doubleCheck = db.prepare(`SELECT id FROM users WHERE role = 'Admin' LIMIT 1`).get();
    if (doubleCheck) {
      throw new Error('ADMIN_ALREADY_CLAIMED');
    }
    db.prepare(
      `INSERT INTO users (id, name, email, phone, password_hash, role, status, email_verified, created_at, updated_at)
       VALUES (?, ?, ?, '+254700000000', ?, 'Admin', 'Active', 1, ?, ?)`
    ).run(adminId, name, email, hashPassword(password), ts, ts);
  });

  try {
    tx();
  } catch {
    res.status(409).json({
      success: false,
      message: 'Administrator account already exists.',
      data: null,
      errors: null,
    });
    return;
  }

  const accessToken = issueSession(res, { id: adminId, email, name, role: 'Admin' });
  recordAuditLog({
    userId: adminId,
    userEmail: email,
    action: 'ADMIN_BOOTSTRAP',
    entityType: 'User',
    entityId: adminId,
    details: 'First-run administrator account claimed',
    ip: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Administrator account initialized successfully.',
    data: {
      accessToken,
      user: {
        id: adminId,
        name,
        email,
        role: 'Admin',
        status: 'Active',
        emailVerified: true,
      },
    },
    errors: null,
  });
});

authRouter.post('/register', rateLimit(15, 60_000), (req: AuthenticatedRequest, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      data: null,
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { name, email, phone, password } = parsed.data;
  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (existing) {
    res.status(409).json({
      success: false,
      message: 'An account with this email already exists.',
      data: null,
      errors: { email: ['Email is already registered'] },
    });
    return;
  }

  const userId = uid();
  const ts = nowIso();
  const verifyToken = generateOpaqueToken();

  db.prepare(
    `INSERT INTO users (id, name, email, phone, password_hash, role, status, email_verified, email_verify_token, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'Customer', 'Active', 0, ?, ?, ?)`
  ).run(userId, name, email, phone ?? null, hashPassword(password), sha256(verifyToken), ts, ts);

  const guestId = typeof req.headers['x-guest-id'] === 'string' ? req.headers['x-guest-id'] : undefined;
  mergeGuestCartIntoUser(guestId, userId);

  createNotification({
    userId,
    type: 'Account',
    title: 'Welcome to Tech-Nara',
    message: 'Your Tech-Nara account is ready. Explore laptops, smartphones, and audio gear with fast KES checkout.',
    link: '/products',
  });

  recordAuditLog({
    userId,
    userEmail: email,
    action: 'USER_REGISTER',
    entityType: 'User',
    entityId: userId,
    ip: req.ip,
  });

  const accessToken = issueSession(res, { id: userId, email, name, role: 'Customer' });

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: {
      accessToken,
      verificationTokenPreview: verifyToken,
      user: {
        id: userId,
        name,
        email,
        phone: phone ?? null,
        role: 'Customer',
        status: 'Active',
        emailVerified: false,
      },
    },
    errors: null,
  });
});

authRouter.post('/login', rateLimit(20, 60_000), (req: AuthenticatedRequest, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      data: null,
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { email, password } = parsed.data;
  const user = db
    .prepare(
      `SELECT id, name, email, phone, password_hash, role, status, email_verified, failed_login_attempts, lockout_until, avatar_url
       FROM users WHERE email = ?`
    )
    .get(email) as any;

  if (!user) {
    res.status(401).json({
      success: false,
      message: 'Invalid email or password.',
      data: null,
      errors: null,
    });
    return;
  }

  if (user.status === 'Suspended') {
    res.status(403).json({
      success: false,
      message: 'This account has been suspended. Please contact Tech-Nara support.',
      data: null,
      errors: null,
    });
    return;
  }

  if (user.lockout_until && new Date(user.lockout_until).getTime() > Date.now()) {
    res.status(423).json({
      success: false,
      message: 'Account temporarily locked due to repeated failed login attempts. Try again later.',
      data: null,
      errors: null,
    });
    return;
  }

  if (!verifyPassword(password, user.password_hash)) {
    const attempts = (user.failed_login_attempts || 0) + 1;
    const lockout = attempts >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null;
    db.prepare(`UPDATE users SET failed_login_attempts = ?, lockout_until = ?, updated_at = ? WHERE id = ?`).run(
      attempts,
      lockout,
      nowIso(),
      user.id
    );
    res.status(401).json({
      success: false,
      message: lockout
        ? 'Too many failed attempts. Account locked for 15 minutes.'
        : 'Invalid email or password.',
      data: null,
      errors: null,
    });
    return;
  }

  db.prepare(`UPDATE users SET failed_login_attempts = 0, lockout_until = NULL, updated_at = ? WHERE id = ?`).run(
    nowIso(),
    user.id
  );

  const guestId = typeof req.headers['x-guest-id'] === 'string' ? req.headers['x-guest-id'] : undefined;
  mergeGuestCartIntoUser(guestId, user.id);

  recordAuditLog({
    userId: user.id,
    userEmail: user.email,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user.id,
    ip: req.ip,
  });

  const accessToken = issueSession(res, {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  res.json({
    success: true,
    message: 'Signed in successfully.',
    data: {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
        emailVerified: Boolean(user.email_verified),
        avatarUrl: user.avatar_url,
      },
    },
    errors: null,
  });
});

authRouter.post('/refresh', (req, res) => {
  const rawToken = req.cookies?.tn_refresh;
  if (!rawToken || typeof rawToken !== 'string') {
    res.status(401).json({
      success: false,
      message: 'No refresh session found.',
      data: null,
      errors: null,
    });
    return;
  }

  const tokenHash = sha256(rawToken);
  const record = db
    .prepare(
      `SELECT rt.id AS token_id, rt.user_id, rt.expires_at, rt.revoked_at,
              u.id, u.name, u.email, u.phone, u.role, u.status, u.email_verified, u.avatar_url
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = ?`
    )
    .get(tokenHash) as any;

  if (!record || record.revoked_at || new Date(record.expires_at).getTime() <= Date.now()) {
    clearRefreshCookie(res);
    res.status(401).json({
      success: false,
      message: 'Session expired. Please sign in again.',
      data: null,
      errors: null,
    });
    return;
  }

  if (record.status === 'Suspended') {
    clearRefreshCookie(res);
    res.status(403).json({
      success: false,
      message: 'Account suspended.',
      data: null,
      errors: null,
    });
    return;
  }

  // Rotate refresh token
  db.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?`).run(nowIso(), record.token_id);
  const accessToken = issueSession(res, {
    id: record.id,
    email: record.email,
    name: record.name,
    role: record.role,
  });

  res.json({
    success: true,
    message: 'Session refreshed.',
    data: {
      accessToken,
      user: {
        id: record.id,
        name: record.name,
        email: record.email,
        phone: record.phone,
        role: record.role,
        status: record.status,
        emailVerified: Boolean(record.email_verified),
        avatarUrl: record.avatar_url,
      },
    },
    errors: null,
  });
});

authRouter.post('/logout', (req, res) => {
  const rawToken = req.cookies?.tn_refresh;
  if (rawToken && typeof rawToken === 'string') {
    db.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?`).run(nowIso(), sha256(rawToken));
  }
  clearRefreshCookie(res);
  res.json({
    success: true,
    message: 'Signed out successfully.',
    data: null,
    errors: null,
  });
});

authRouter.post('/forgot-password', rateLimit(10, 60_000), (req, res) => {
  const parsed = z.object({ email: z.string().trim().email().toLowerCase() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Please provide a valid email address.',
      data: null,
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const user = db.prepare(`SELECT id, email FROM users WHERE email = ?`).get(parsed.data.email) as
    | { id: string; email: string }
    | undefined;

  let tokenPreview: string | undefined;
  if (user) {
    const rawToken = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
    db.prepare(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`
    ).run(uid(), user.id, sha256(rawToken), expiresAt, nowIso());
    tokenPreview = rawToken;
  }

  res.json({
    success: true,
    message: 'If an account matches that email, password reset instructions have been issued.',
    data: process.env.NODE_ENV !== 'production' && tokenPreview ? { sandboxResetToken: tokenPreview } : null,
    errors: null,
  });
});

authRouter.post('/reset-password', rateLimit(10, 60_000), (req, res) => {
  const parsed = z
    .object({
      token: z.string().min(16),
      newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      data: null,
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const record = db
    .prepare(
      `SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?`
    )
    .get(sha256(parsed.data.token)) as any;

  if (!record || record.used_at || new Date(record.expires_at).getTime() <= Date.now()) {
    res.status(400).json({
      success: false,
      message: 'Reset token is invalid or has expired.',
      data: null,
      errors: null,
    });
    return;
  }

  const ts = nowIso();
  db.transaction(() => {
    db.prepare(`UPDATE users SET password_hash = ?, failed_login_attempts = 0, lockout_until = NULL, updated_at = ? WHERE id = ?`).run(
      hashPassword(parsed.data.newPassword),
      ts,
      record.user_id
    );
    db.prepare(`UPDATE password_reset_tokens SET used_at = ? WHERE id = ?`).run(ts, record.id);
    db.prepare(`UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ?`).run(ts, record.user_id);
  })();

  res.json({
    success: true,
    message: 'Password updated successfully. You can now sign in.',
    data: null,
    errors: null,
  });
});

authRouter.post('/verify-email', (req, res) => {
  const parsed = z.object({ token: z.string().min(10) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid verification token.', data: null, errors: null });
    return;
  }
  const user = db.prepare(`SELECT id FROM users WHERE email_verify_token = ?`).get(sha256(parsed.data.token)) as
    | { id: string }
    | undefined;
  if (!user) {
    res.status(400).json({ success: false, message: 'Verification token is invalid or already used.', data: null, errors: null });
    return;
  }
  db.prepare(`UPDATE users SET email_verified = 1, email_verify_token = NULL, updated_at = ? WHERE id = ?`).run(nowIso(), user.id);
  res.json({ success: true, message: 'Email verified successfully.', data: null, errors: null });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = db
    .prepare(`SELECT id, name, email, phone, role, status, email_verified, avatar_url, created_at FROM users WHERE id = ?`)
    .get(req.user!.sub) as any;

  if (!user) {
    res.status(404).json({ success: false, message: 'User not found.', data: null, errors: null });
    return;
  }

  res.json({
    success: true,
    message: 'User retrieved successfully',
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      emailVerified: Boolean(user.email_verified),
      avatarUrl: user.avatar_url,
      createdAt: user.created_at,
    },
    errors: null,
  });
});
