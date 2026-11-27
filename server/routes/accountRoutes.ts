import { Router } from 'express';
import { z } from 'zod';
import { db, uid, nowIso, recalculateProductRating } from '../db.ts';
import { requireAuth, hashPassword, verifyPassword, type AuthenticatedRequest } from '../security.ts';

export const accountRouter = Router();

accountRouter.use(requireAuth);

accountRouter.get('/overview', (req: AuthenticatedRequest, res) => {
  const userId = req.user!.sub;
  const stats = db
    .prepare(
      `SELECT COUNT(*) AS total_orders,
              SUM(CASE WHEN order_status IN ('Pending', 'AwaitingPayment', 'Paid', 'Processing', 'ReadyForDispatch', 'Shipped') THEN 1 ELSE 0 END) AS active_orders,
              SUM(CASE WHEN order_status = 'Delivered' THEN 1 ELSE 0 END) AS completed_orders,
              COALESCE(SUM(CASE WHEN order_status != 'Cancelled' AND order_status != 'Refunded' THEN total_amount ELSE 0 END), 0) AS total_spent
       FROM orders WHERE user_id = ?`
    )
    .get(userId) as any;

  const recentOrders = db
    .prepare(`SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`)
    .all(userId);

  const unreadNotifications = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0`).get(userId) as { cnt: number }
  ).cnt;

  res.json({
    success: true,
    message: 'Customer overview retrieved',
    data: {
      totalOrders: stats?.total_orders || 0,
      pendingOrders: stats?.active_orders || 0,
      completedOrders: stats?.completed_orders || 0,
      totalSpent: stats?.total_spent || 0,
      unreadNotifications,
      recentOrders,
    },
    errors: null,
  });
});

accountRouter.get('/profile', (req: AuthenticatedRequest, res) => {
  const user = db
    .prepare(`SELECT id, name, email, phone, role, status, email_verified, avatar_url, created_at FROM users WHERE id = ?`)
    .get(req.user!.sub);
  res.json({ success: true, message: 'Profile retrieved', data: user, errors: null });
});

accountRouter.put('/profile', (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(100),
      phone: z.string().trim().min(9).max(24).optional().nullable(),
      avatarUrl: z.string().trim().max(300).optional().nullable(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const ts = nowIso();
  db.prepare(`UPDATE users SET name = ?, phone = ?, avatar_url = ?, updated_at = ? WHERE id = ?`).run(
    parsed.data.name,
    parsed.data.phone ?? null,
    parsed.data.avatarUrl ?? null,
    ts,
    req.user!.sub
  );

  const updated = db
    .prepare(`SELECT id, name, email, phone, role, status, email_verified, avatar_url FROM users WHERE id = ?`)
    .get(req.user!.sub);
  res.json({ success: true, message: 'Profile updated successfully.', data: updated, errors: null });
});

accountRouter.put('/password', (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const user = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.user!.sub) as { password_hash: string } | undefined;
  if (!user || !verifyPassword(parsed.data.currentPassword, user.password_hash)) {
    res.status(400).json({ success: false, message: 'Current password is incorrect.', data: null, errors: null });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
    hashPassword(parsed.data.newPassword),
    nowIso(),
    req.user!.sub
  );
  res.json({ success: true, message: 'Password updated successfully.', data: null, errors: null });
});

// ADDRESSES
accountRouter.get('/addresses', (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(`SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC`)
    .all(req.user!.sub);
  res.json({ success: true, message: 'Addresses retrieved', data: rows, errors: null });
});

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(9).max(24),
  county: z.string().trim().min(2).max(60),
  town: z.string().trim().min(2).max(80),
  estate: z.string().trim().max(80).optional().nullable(),
  street: z.string().trim().min(2).max(150),
  building: z.string().trim().max(100).optional().nullable(),
  instructions: z.string().trim().max(250).optional().nullable(),
  isDefault: z.boolean().optional(),
});

accountRouter.post('/addresses', (req: AuthenticatedRequest, res) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }
  const d = parsed.data;
  const ts = nowIso();
  const id = uid();

  db.transaction(() => {
    const existingCount = (db.prepare(`SELECT COUNT(*) AS cnt FROM addresses WHERE user_id = ?`).get(req.user!.sub) as { cnt: number }).cnt;
    const shouldBeDefault = d.isDefault || existingCount === 0 ? 1 : 0;
    if (shouldBeDefault) {
      db.prepare(`UPDATE addresses SET is_default = 0 WHERE user_id = ?`).run(req.user!.sub);
    }
    db.prepare(
      `INSERT INTO addresses (id, user_id, label, full_name, phone, county, town, estate, street, building, instructions, is_default, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.user!.sub, d.label, d.fullName, d.phone, d.county, d.town, d.estate ?? null, d.street, d.building ?? null, d.instructions ?? null, shouldBeDefault, ts, ts);
  })();

  const created = db.prepare(`SELECT * FROM addresses WHERE id = ?`).get(id);
  res.status(201).json({ success: true, message: 'Address saved', data: created, errors: null });
});

accountRouter.put('/addresses/:id', (req: AuthenticatedRequest, res) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }
  const existing = db.prepare(`SELECT id FROM addresses WHERE id = ? AND user_id = ?`).get(req.params.id, req.user!.sub);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Address not found', data: null, errors: null });
    return;
  }
  const d = parsed.data;
  const ts = nowIso();
  db.transaction(() => {
    if (d.isDefault) {
      db.prepare(`UPDATE addresses SET is_default = 0 WHERE user_id = ?`).run(req.user!.sub);
    }
    db.prepare(
      `UPDATE addresses SET label = ?, full_name = ?, phone = ?, county = ?, town = ?, estate = ?, street = ?, building = ?, instructions = ?, is_default = COALESCE(?, is_default), updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      d.label,
      d.fullName,
      d.phone,
      d.county,
      d.town,
      d.estate ?? null,
      d.street,
      d.building ?? null,
      d.instructions ?? null,
      d.isDefault === undefined ? null : d.isDefault ? 1 : 0,
      ts,
      req.params.id,
      req.user!.sub
    );
  })();

  res.json({ success: true, message: 'Address updated', data: db.prepare(`SELECT * FROM addresses WHERE id = ?`).get(req.params.id), errors: null });
});

accountRouter.delete('/addresses/:id', (req: AuthenticatedRequest, res) => {
  db.prepare(`DELETE FROM addresses WHERE id = ? AND user_id = ?`).run(req.params.id, req.user!.sub);
  res.json({ success: true, message: 'Address deleted', data: null, errors: null });
});

// REVIEWS
accountRouter.get('/reviews', (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT r.*, p.name AS product_name, p.slug AS product_slug
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(req.user!.sub);

  const reviewableProducts = db
    .prepare(
      `SELECT DISTINCT p.id, p.name, p.slug
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       WHERE o.user_id = ? AND o.order_status IN ('Paid', 'Processing', 'ReadyForDispatch', 'Shipped', 'Delivered')
         AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.product_id = p.id AND r.user_id = ?)`
    )
    .all(req.user!.sub, req.user!.sub);

  res.json({ success: true, message: 'Reviews retrieved', data: { reviews: rows, reviewableProducts }, errors: null });
});

accountRouter.put('/reviews/:id', (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      rating: z.number().int().min(1).max(5),
      title: z.string().trim().min(3).max(120),
      comment: z.string().trim().min(10).max(1500),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }
  const existing = db.prepare(`SELECT id, product_id FROM reviews WHERE id = ? AND user_id = ?`).get(req.params.id, req.user!.sub) as any;
  if (!existing) {
    res.status(404).json({ success: false, message: 'Review not found', data: null, errors: null });
    return;
  }
  db.prepare(`UPDATE reviews SET rating = ?, title = ?, comment = ?, updated_at = ? WHERE id = ?`).run(
    parsed.data.rating,
    parsed.data.title,
    parsed.data.comment,
    nowIso(),
    existing.id
  );
  recalculateProductRating(existing.product_id);
  res.json({ success: true, message: 'Review updated', data: null, errors: null });
});

// NOTIFICATIONS
accountRouter.get('/notifications', (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`)
    .all(req.user!.sub);
  res.json({ success: true, message: 'Notifications retrieved', data: rows, errors: null });
});

accountRouter.put('/notifications/read-all', (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.user!.sub);
  res.json({ success: true, message: 'All notifications marked as read', data: null, errors: null });
});

accountRouter.put('/notifications/:id/read', (req: AuthenticatedRequest, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(req.params.id, req.user!.sub);
  res.json({ success: true, message: 'Notification marked as read', data: null, errors: null });
});

// CUSTOMER SUPPORT TICKETS
accountRouter.get('/support', (req: AuthenticatedRequest, res) => {
  const tickets = db
    .prepare(`SELECT * FROM support_tickets WHERE user_id = ? ORDER BY updated_at DESC`)
    .all(req.user!.sub) as any[];

  const enriched = tickets.map((t) => ({
    ...t,
    messages: db.prepare(`SELECT * FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC`).all(t.id),
  }));

  res.json({ success: true, message: 'Support tickets retrieved', data: enriched, errors: null });
});

accountRouter.post('/support', (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      subject: z.string().trim().min(4).max(140),
      category: z.string().trim().min(2).max(40).default('General'),
      message: z.string().trim().min(10).max(2000),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const ts = nowIso();
  const id = uid();
  const ticketNumber = `SUP-${Math.floor(10000 + Math.random() * 89999)}`;

  db.transaction(() => {
    db.prepare(
      `INSERT INTO support_tickets (id, ticket_number, user_id, name, email, subject, category, status, priority, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Open', 'Normal', ?, ?)`
    ).run(id, ticketNumber, req.user!.sub, req.user!.name, req.user!.email, parsed.data.subject, parsed.data.category, ts, ts);

    db.prepare(
      `INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, message, created_at)
       VALUES (?, ?, ?, 'Customer', ?, ?)`
    ).run(uid(), id, req.user!.sub, parsed.data.message, ts);
  })();

  res.status(201).json({ success: true, message: `Support ticket ${ticketNumber} created.`, data: { id, ticketNumber }, errors: null });
});

accountRouter.post('/support/:id/messages', (req: AuthenticatedRequest, res) => {
  const parsed = z.object({ message: z.string().trim().min(2).max(2000) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Message cannot be empty', data: null, errors: null });
    return;
  }
  const ticket = db.prepare(`SELECT id FROM support_tickets WHERE id = ? AND user_id = ?`).get(req.params.id, req.user!.sub);
  if (!ticket) {
    res.status(404).json({ success: false, message: 'Ticket not found', data: null, errors: null });
    return;
  }
  const ts = nowIso();
  db.prepare(
    `INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, message, created_at) VALUES (?, ?, ?, 'Customer', ?, ?)`
  ).run(uid(), req.params.id, req.user!.sub, parsed.data.message, ts);
  db.prepare(`UPDATE support_tickets SET updated_at = ? WHERE id = ?`).run(ts, req.params.id);
  res.status(201).json({ success: true, message: 'Reply sent', data: null, errors: null });
});
