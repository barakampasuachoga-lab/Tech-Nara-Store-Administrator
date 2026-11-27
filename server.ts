import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { initSchema, seedDatabase, db, uid, nowIso } from './server/db.ts';
import { verifyOriginForMutations, optionalAuth, rateLimit, type AuthenticatedRequest } from './server/security.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { catalogRouter } from './server/routes/catalogRoutes.ts';
import { cartCheckoutRouter } from './server/routes/cartCheckoutRoutes.ts';
import { accountRouter } from './server/routes/accountRoutes.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';

async function startServer() {
  initSchema();
  seedDatabase();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false, // Allow AI Studio iframe preview
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(verifyOriginForMutations);

  // Health check
  app.get('/api/v1/health', (_req, res) => {
    res.json({ success: true, message: 'Tech-Nara API operational', data: { brand: 'Tech-Nara', currency: 'KES' }, errors: null });
  });

  // Public contact support endpoint
  app.post('/api/v1/support/contact', optionalAuth, rateLimit(10, 60_000), (req: AuthenticatedRequest, res) => {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(100),
        email: z.string().trim().email().toLowerCase(),
        subject: z.string().trim().min(3).max(140),
        category: z.string().trim().max(40).default('General'),
        message: z.string().trim().min(10).max(2000),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
      return;
    }

    const d = parsed.data;
    const ts = nowIso();
    const id = uid();
    const ticketNumber = `SUP-${Math.floor(10000 + Math.random() * 89999)}`;

    db.transaction(() => {
      db.prepare(
        `INSERT INTO support_tickets (id, ticket_number, user_id, name, email, subject, category, status, priority, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Open', 'Normal', ?, ?)`
      ).run(id, ticketNumber, req.user?.sub ?? null, d.name, d.email, d.subject, d.category, ts, ts);

      db.prepare(
        `INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, message, created_at) VALUES (?, ?, ?, 'Customer', ?, ?)`
      ).run(uid(), id, req.user?.sub ?? null, d.message, ts);
    })();

    res.status(201).json({
      success: true,
      message: `Inquiry received (${ticketNumber}). Our Nairobi support desk will respond shortly.`,
      data: { ticketNumber },
      errors: null,
    });
  });

  // API v1 Routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1', catalogRouter);
  app.use('/api/v1', cartCheckoutRouter);
  app.use('/api/v1/account', accountRouter);
  app.use('/api/v1/admin', adminRouter);

  // API 404 handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ success: false, message: 'API endpoint not found', data: null, errors: null });
  });

  // Global error handler
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({
      success: false,
      message: 'An unexpected server error occurred.',
      data: null,
      errors: null,
    });
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist/index.html'));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tech-Nara server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Tech-Nara server:', err);
  process.exit(1);
});
