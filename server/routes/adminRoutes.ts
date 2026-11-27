import { Router } from 'express';
import { z } from 'zod';
import { db, uid, nowIso, recordAuditLog, createNotification, recalculateProductRating } from '../db.ts';
import { requireAuth, requireAdmin, type AuthenticatedRequest } from '../security.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: any) => {
    const str = String(v ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

// DASHBOARD OVERVIEW & ANALYTICS
adminRouter.get('/dashboard', (_req, res) => {
  const totals = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN order_status NOT IN ('Cancelled', 'Refunded') THEN total_amount ELSE 0 END), 0) AS total_revenue,
        COUNT(*) AS total_orders,
        SUM(CASE WHEN order_status IN ('Pending', 'AwaitingPayment', 'Processing') THEN 1 ELSE 0 END) AS pending_orders,
        SUM(CASE WHEN payment_status IN ('Pending', 'Processing') AND order_status != 'Cancelled' THEN 1 ELSE 0 END) AS pending_payments
       FROM orders`
    )
    .get() as any;

  const todaySales = (
    db
      .prepare(
        `SELECT COALESCE(SUM(total_amount), 0) AS s FROM orders WHERE date(created_at) = date('now') AND order_status NOT IN ('Cancelled', 'Refunded')`
      )
      .get() as { s: number }
  ).s;

  const weeklySales = (
    db
      .prepare(
        `SELECT COALESCE(SUM(total_amount), 0) AS s FROM orders WHERE datetime(created_at) >= datetime('now', '-7 days') AND order_status NOT IN ('Cancelled', 'Refunded')`
      )
      .get() as { s: number }
  ).s;

  const monthlySales = (
    db
      .prepare(
        `SELECT COALESCE(SUM(total_amount), 0) AS s FROM orders WHERE datetime(created_at) >= datetime('now', '-30 days') AND order_status NOT IN ('Cancelled', 'Refunded')`
      )
      .get() as { s: number }
  ).s;

  const totalCustomers = (db.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'Customer'`).get() as { c: number }).c;
  const totalProducts = (db.prepare(`SELECT COUNT(*) AS c FROM products WHERE deleted_at IS NULL`).get() as { c: number }).c;
  const lowStockCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM products WHERE deleted_at IS NULL AND stock_quantity <= stock_threshold`).get() as { c: number }
  ).c;

  const salesOverTime = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS date,
              COALESCE(SUM(CASE WHEN order_status NOT IN ('Cancelled', 'Refunded') THEN total_amount ELSE 0 END), 0) AS revenue,
              COUNT(*) AS orders
       FROM orders
       WHERE datetime(created_at) >= datetime('now', '-30 days')
       GROUP BY substr(created_at, 1, 10)
       ORDER BY date ASC`
    )
    .all();

  const ordersByStatus = db
    .prepare(`SELECT order_status AS status, COUNT(*) AS count FROM orders GROUP BY order_status`)
    .all();

  const salesByCategory = db
    .prepare(
      `SELECT c.name AS category, COALESCE(SUM(oi.line_total), 0) AS revenue, COALESCE(SUM(oi.quantity), 0) AS units
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       JOIN categories c ON c.id = p.category_id
       WHERE o.order_status NOT IN ('Cancelled', 'Refunded')
       GROUP BY c.id
       ORDER BY revenue DESC`
    )
    .all();

  const topProducts = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.price, p.discount_price, p.stock_quantity, p.sales_count,
              COALESCE(SUM(oi.line_total), 0) AS revenue
       FROM products p
       LEFT JOIN order_items oi ON oi.product_id = p.id
       WHERE p.deleted_at IS NULL
       GROUP BY p.id
       ORDER BY p.sales_count DESC
       LIMIT 6`
    )
    .all();

  const customerGrowth = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS customers
       FROM users WHERE role = 'Customer'
       GROUP BY substr(created_at, 1, 10)
       ORDER BY date ASC`
    )
    .all();

  const recentOrders = db.prepare(`SELECT * FROM orders ORDER BY created_at DESC LIMIT 6`).all();

  res.json({
    success: true,
    message: 'Admin dashboard metrics retrieved',
    data: {
      kpis: {
        totalRevenue: totals.total_revenue,
        totalOrders: totals.total_orders,
        totalCustomers,
        totalProducts,
        lowStockProducts: lowStockCount,
        pendingOrders: totals.pending_orders || 0,
        pendingPayments: totals.pending_payments || 0,
        todaySales,
        weeklySales,
        monthlySales,
      },
      charts: {
        salesOverTime,
        ordersByStatus,
        salesByCategory,
        topProducts,
        customerGrowth,
      },
      recentOrders,
    },
    errors: null,
  });
});

adminRouter.get('/analytics/sales', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS orders, COALESCE(SUM(total_amount), 0) AS revenue
       FROM orders WHERE order_status NOT IN ('Cancelled', 'Refunded')
       GROUP BY substr(created_at, 1, 10) ORDER BY date ASC`
    )
    .all();
  res.json({ success: true, message: 'Sales analytics retrieved', data: rows, errors: null });
});

adminRouter.get('/analytics/products', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.stock_quantity, p.sales_count, p.rating_average, c.name AS category_name
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.deleted_at IS NULL ORDER BY p.sales_count DESC`
    )
    .all();
  res.json({ success: true, message: 'Product analytics retrieved', data: rows, errors: null });
});

adminRouter.get('/analytics/customers', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.status, u.created_at,
              COUNT(o.id) AS order_count,
              COALESCE(SUM(CASE WHEN o.order_status NOT IN ('Cancelled', 'Refunded') THEN o.total_amount ELSE 0 END), 0) AS total_spent
       FROM users u LEFT JOIN orders o ON o.user_id = u.id
       WHERE u.role = 'Customer'
       GROUP BY u.id ORDER BY total_spent DESC`
    )
    .all();
  res.json({ success: true, message: 'Customer analytics retrieved', data: rows, errors: null });
});

// ADMIN PRODUCTS CRUD
const productSchema = z.object({
  name: z.string().trim().min(2).max(160),
  sku: z.string().trim().min(2).max(50),
  shortDescription: z.string().trim().min(5).max(300),
  description: z.string().trim().min(10).max(5000),
  categoryId: z.string().min(1),
  brandId: z.string().min(1),
  price: z.number().positive(),
  discountPrice: z.number().positive().nullable().optional(),
  costPrice: z.number().nonnegative().default(0),
  stockQuantity: z.number().int().nonnegative().default(0),
  stockThreshold: z.number().int().nonnegative().default(5),
  status: z.enum(['Active', 'Draft', 'Archived', 'OutOfStock']).default('Active'),
  isFeatured: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  images: z.array(z.string().trim().min(1)).min(1),
  specifications: z.array(z.object({ key: z.string().trim().min(1), value: z.string().trim().min(1) })).default([]),
});

adminRouter.get('/products', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const where = [`p.deleted_at IS NULL`];
  const params: any[] = [];
  if (q) {
    where.push(`(p.name LIKE ? OR p.sku LIKE ?)`);
    params.push(`%${q}%`, `%${q}%`);
  }

  const rows = db
    .prepare(
      `SELECT p.*, c.name AS category_name, b.name AS brand_name,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image
       FROM products p
       JOIN categories c ON c.id = p.category_id
       JOIN brands b ON b.id = p.brand_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.updated_at DESC`
    )
    .all(...params) as any[];

  const enriched = rows.map((r) => ({
    ...r,
    images: db.prepare(`SELECT id, url, alt_text, is_primary FROM product_images WHERE product_id = ? ORDER BY sort_order ASC`).all(r.id),
    specifications: db
      .prepare(`SELECT id, spec_key AS key, spec_value AS value FROM product_specifications WHERE product_id = ? ORDER BY sort_order ASC`)
      .all(r.id),
  }));

  res.json({ success: true, message: 'Admin products retrieved', data: enriched, errors: null });
});

adminRouter.post('/products', (req: AuthenticatedRequest, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const d = parsed.data;
  const skuTaken = db.prepare(`SELECT id FROM products WHERE sku = ?`).get(d.sku);
  if (skuTaken) {
    res.status(409).json({ success: false, message: 'SKU already exists.', data: null, errors: { sku: ['SKU must be unique'] } });
    return;
  }

  const id = uid();
  const baseSlug = slugify(d.name);
  const slugConflict = db.prepare(`SELECT id FROM products WHERE slug = ?`).get(baseSlug);
  const slug = slugConflict ? `${baseSlug}-${id.slice(0, 6)}` : baseSlug;
  const ts = nowIso();

  db.transaction(() => {
    db.prepare(
      `INSERT INTO products (
        id, name, slug, sku, short_description, description, category_id, brand_id,
        price, discount_price, cost_price, stock_quantity, stock_threshold, status,
        is_featured, is_new_arrival, is_best_seller, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      d.name,
      slug,
      d.sku,
      d.shortDescription,
      d.description,
      d.categoryId,
      d.brandId,
      d.price,
      d.discountPrice ?? null,
      d.costPrice,
      d.stockQuantity,
      d.stockThreshold,
      d.status,
      d.isFeatured ? 1 : 0,
      d.isNewArrival ? 1 : 0,
      d.isBestSeller ? 1 : 0,
      ts,
      ts
    );

    const insImg = db.prepare(`INSERT INTO product_images (id, product_id, url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, ?, ?)`);
    d.images.forEach((url, idx) => insImg.run(uid(), id, url, d.name, idx === 0 ? 1 : 0, idx));

    const insSpec = db.prepare(`INSERT INTO product_specifications (id, product_id, spec_key, spec_value, sort_order) VALUES (?, ?, ?, ?, ?)`);
    d.specifications.forEach((sp, idx) => insSpec.run(uid(), id, sp.key, sp.value, idx));

    if (d.stockQuantity > 0) {
      db.prepare(
        `INSERT INTO inventory_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, notes, created_by, created_at)
         VALUES (?, ?, 'Purchase', ?, 0, ?, 'Initial product creation stock', ?, ?)`
      ).run(uid(), id, d.stockQuantity, d.stockQuantity, req.user!.sub, ts);
    }
  })();

  recordAuditLog({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    action: 'PRODUCT_CREATED',
    entityType: 'Product',
    entityId: id,
    details: `${d.name} (${d.sku})`,
    ip: req.ip,
  });

  res.status(201).json({ success: true, message: 'Product created successfully.', data: { id, slug }, errors: null });
});

adminRouter.put('/products/:id', (req: AuthenticatedRequest, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const existing = db.prepare(`SELECT * FROM products WHERE id = ? AND deleted_at IS NULL`).get(req.params.id) as any;
  if (!existing) {
    res.status(404).json({ success: false, message: 'Product not found', data: null, errors: null });
    return;
  }

  const d = parsed.data;
  const ts = nowIso();

  db.transaction(() => {
    db.prepare(
      `UPDATE products SET
        name = ?, sku = ?, short_description = ?, description = ?, category_id = ?, brand_id = ?,
        price = ?, discount_price = ?, cost_price = ?, stock_quantity = ?, stock_threshold = ?, status = ?,
        is_featured = ?, is_new_arrival = ?, is_best_seller = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      d.name,
      d.sku,
      d.shortDescription,
      d.description,
      d.categoryId,
      d.brandId,
      d.price,
      d.discountPrice ?? null,
      d.costPrice,
      d.stockQuantity,
      d.stockThreshold,
      d.status,
      d.isFeatured ? 1 : 0,
      d.isNewArrival ? 1 : 0,
      d.isBestSeller ? 1 : 0,
      ts,
      existing.id
    );

    db.prepare(`DELETE FROM product_images WHERE product_id = ?`).run(existing.id);
    const insImg = db.prepare(`INSERT INTO product_images (id, product_id, url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, ?, ?)`);
    d.images.forEach((url, idx) => insImg.run(uid(), existing.id, url, d.name, idx === 0 ? 1 : 0, idx));

    db.prepare(`DELETE FROM product_specifications WHERE product_id = ?`).run(existing.id);
    const insSpec = db.prepare(`INSERT INTO product_specifications (id, product_id, spec_key, spec_value, sort_order) VALUES (?, ?, ?, ?, ?)`);
    d.specifications.forEach((sp, idx) => insSpec.run(uid(), existing.id, sp.key, sp.value, idx));

    if (d.stockQuantity !== existing.stock_quantity) {
      const diff = d.stockQuantity - existing.stock_quantity;
      db.prepare(
        `INSERT INTO inventory_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, notes, created_by, created_at)
         VALUES (?, ?, 'Adjustment', ?, ?, ?, 'Updated via product editor', ?, ?)`
      ).run(uid(), existing.id, diff, existing.stock_quantity, d.stockQuantity, req.user!.sub, ts);
    }
  })();

  recordAuditLog({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    action: 'PRODUCT_UPDATED',
    entityType: 'Product',
    entityId: existing.id,
    details: `${d.name} (${d.sku})`,
    ip: req.ip,
  });

  res.json({ success: true, message: 'Product updated successfully.', data: null, errors: null });
});

adminRouter.delete('/products/:id', (req: AuthenticatedRequest, res) => {
  const ts = nowIso();
  db.prepare(`UPDATE products SET status = 'Archived', deleted_at = ?, updated_at = ? WHERE id = ?`).run(ts, ts, req.params.id);
  recordAuditLog({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    action: 'PRODUCT_ARCHIVED',
    entityType: 'Product',
    entityId: req.params.id,
    ip: req.ip,
  });
  res.json({ success: true, message: 'Product archived successfully.', data: null, errors: null });
});

// CATEGORIES & BRANDS
adminRouter.get('/categories', (_req, res) => {
  res.json({ success: true, message: 'Categories retrieved', data: db.prepare(`SELECT * FROM categories ORDER BY display_order ASC`).all(), errors: null });
});

adminRouter.post('/categories', (req: AuthenticatedRequest, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(250).optional() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid category', data: null, errors: null });
    return;
  }
  const id = uid();
  const ts = nowIso();
  db.prepare(`INSERT INTO categories (id, name, slug, description, icon_name, display_order, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 'Box', 99, 1, ?, ?)`).run(
    id,
    parsed.data.name,
    slugify(parsed.data.name),
    parsed.data.description ?? '',
    ts,
    ts
  );
  res.status(201).json({ success: true, message: 'Category created', data: { id }, errors: null });
});

adminRouter.put('/categories/:id', (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(250).optional(), is_active: z.number().optional() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid category', data: null, errors: null });
    return;
  }
  db.prepare(`UPDATE categories SET name = ?, slug = ?, description = ?, is_active = COALESCE(?, is_active), updated_at = ? WHERE id = ?`).run(
    parsed.data.name,
    slugify(parsed.data.name),
    parsed.data.description ?? '',
    parsed.data.is_active ?? null,
    nowIso(),
    req.params.id
  );
  res.json({ success: true, message: 'Category updated', data: null, errors: null });
});

adminRouter.delete('/categories/:id', (req, res) => {
  const used = db.prepare(`SELECT id FROM products WHERE category_id = ? AND deleted_at IS NULL LIMIT 1`).get(req.params.id);
  if (used) {
    res.status(409).json({ success: false, message: 'Cannot delete a category with active products.', data: null, errors: null });
    return;
  }
  db.prepare(`DELETE FROM categories WHERE id = ?`).run(req.params.id);
  res.json({ success: true, message: 'Category deleted', data: null, errors: null });
});

adminRouter.get('/brands', (_req, res) => {
  res.json({ success: true, message: 'Brands retrieved', data: db.prepare(`SELECT * FROM brands ORDER BY name ASC`).all(), errors: null });
});

adminRouter.post('/brands', (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(250).optional() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid brand', data: null, errors: null });
    return;
  }
  const id = uid();
  const ts = nowIso();
  db.prepare(`INSERT INTO brands (id, name, slug, description, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)`).run(
    id,
    parsed.data.name,
    slugify(parsed.data.name),
    parsed.data.description ?? '',
    ts,
    ts
  );
  res.status(201).json({ success: true, message: 'Brand created', data: { id }, errors: null });
});

adminRouter.put('/brands/:id', (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(250).optional() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid brand', data: null, errors: null });
    return;
  }
  db.prepare(`UPDATE brands SET name = ?, slug = ?, description = ?, updated_at = ? WHERE id = ?`).run(
    parsed.data.name,
    slugify(parsed.data.name),
    parsed.data.description ?? '',
    nowIso(),
    req.params.id
  );
  res.json({ success: true, message: 'Brand updated', data: null, errors: null });
});

adminRouter.delete('/brands/:id', (req, res) => {
  const used = db.prepare(`SELECT id FROM products WHERE brand_id = ? AND deleted_at IS NULL LIMIT 1`).get(req.params.id);
  if (used) {
    res.status(409).json({ success: false, message: 'Cannot delete a brand assigned to products.', data: null, errors: null });
    return;
  }
  db.prepare(`DELETE FROM brands WHERE id = ?`).run(req.params.id);
  res.json({ success: true, message: 'Brand deleted', data: null, errors: null });
});

// INVENTORY MANAGEMENT
adminRouter.get('/inventory', (_req, res) => {
  const items = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.stock_quantity, p.stock_threshold, p.status, p.price, p.cost_price, c.name AS category_name
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.deleted_at IS NULL ORDER BY p.stock_quantity ASC`
    )
    .all();
  const movements = db
    .prepare(
      `SELECT m.*, p.name AS product_name, p.sku AS product_sku
       FROM inventory_movements m JOIN products p ON p.id = m.product_id
       ORDER BY m.created_at DESC LIMIT 80`
    )
    .all();

  res.json({ success: true, message: 'Inventory retrieved', data: { items, movements }, errors: null });
});

adminRouter.get('/inventory/low-stock', (_req, res) => {
  const items = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.stock_quantity, p.stock_threshold, p.status, c.name AS category_name
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.deleted_at IS NULL AND p.stock_quantity <= p.stock_threshold
       ORDER BY p.stock_quantity ASC`
    )
    .all();
  res.json({ success: true, message: 'Low-stock alerts retrieved', data: items, errors: null });
});

adminRouter.post('/inventory/adjustments', (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      productId: z.string().min(1),
      movementType: z.enum(['Purchase', 'Sale', 'Adjustment', 'Return', 'Damaged', 'Restock']),
      quantityChange: z.number().int().refine((n) => n !== 0, 'Quantity change cannot be zero'),
      notes: z.string().trim().min(2).max(300),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const d = parsed.data;
  const prod = db.prepare(`SELECT id, name, stock_quantity, status FROM products WHERE id = ?`).get(d.productId) as any;
  if (!prod) {
    res.status(404).json({ success: false, message: 'Product not found', data: null, errors: null });
    return;
  }

  const nextStock = prod.stock_quantity + d.quantityChange;
  if (nextStock < 0) {
    res.status(409).json({ success: false, message: 'Adjustment would result in negative stock.', data: null, errors: null });
    return;
  }

  const ts = nowIso();
  db.transaction(() => {
    const nextStatus = nextStock === 0 ? 'OutOfStock' : prod.status === 'OutOfStock' ? 'Active' : prod.status;
    db.prepare(`UPDATE products SET stock_quantity = ?, status = ?, updated_at = ? WHERE id = ?`).run(nextStock, nextStatus, ts, prod.id);
    db.prepare(
      `INSERT INTO inventory_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(uid(), prod.id, d.movementType, d.quantityChange, prod.stock_quantity, nextStock, d.notes, req.user!.sub, ts);
  })();

  recordAuditLog({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    action: 'INVENTORY_ADJUSTED',
    entityType: 'Product',
    entityId: prod.id,
    details: `${prod.name}: ${d.movementType} (${d.quantityChange > 0 ? '+' : ''}${d.quantityChange}) -> ${nextStock}`,
    ip: req.ip,
  });

  res.json({ success: true, message: 'Inventory adjusted successfully.', data: { newStock: nextStock }, errors: null });
});

// ADMIN ORDERS
adminRouter.get('/orders', (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const payStatus = typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const where: string[] = ['1=1'];
  const params: any[] = [];
  if (status) {
    where.push(`order_status = ?`);
    params.push(status);
  }
  if (payStatus) {
    where.push(`payment_status = ?`);
    params.push(payStatus);
  }
  if (q) {
    where.push(`(order_number LIKE ? OR customer_name LIKE ? OR customer_email LIKE ?)`);
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const orders = db.prepare(`SELECT * FROM orders WHERE ${where.join(' AND ')} ORDER BY created_at DESC`).all(...params) as any[];
  const enriched = orders.map((o) => ({
    ...o,
    items: db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(o.id),
    payment: db.prepare(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`).get(o.id),
    history: db.prepare(`SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC`).all(o.id),
  }));

  res.json({ success: true, message: 'Admin orders retrieved', data: enriched, errors: null });
});

adminRouter.get('/orders/:id', (req, res) => {
  const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(req.params.id) as any;
  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found', data: null, errors: null });
    return;
  }
  res.json({
    success: true,
    message: 'Order retrieved',
    data: {
      ...order,
      items: db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(order.id),
      history: db.prepare(`SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC`).all(order.id),
      payment: db.prepare(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`).get(order.id),
    },
    errors: null,
  });
});

adminRouter.put('/orders/:id/status', (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      orderStatus: z.enum(['Pending', 'AwaitingPayment', 'Paid', 'Processing', 'ReadyForDispatch', 'Shipped', 'Delivered', 'Cancelled', 'Returned', 'Refunded']),
      note: z.string().trim().max(300).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid status', data: null, errors: null });
    return;
  }

  const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(req.params.id) as any;
  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found', data: null, errors: null });
    return;
  }

  const ts = nowIso();
  db.transaction(() => {
    db.prepare(`UPDATE orders SET order_status = ?, updated_at = ? WHERE id = ?`).run(parsed.data.orderStatus, ts, order.id);
    db.prepare(`INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      uid(),
      order.id,
      parsed.data.orderStatus,
      parsed.data.note || `Updated to ${parsed.data.orderStatus} by administrator.`,
      req.user!.sub,
      ts
    );
    if (order.user_id) {
      createNotification({
        userId: order.user_id,
        type: 'Order',
        title: `Order ${order.order_number} Update`,
        message: `Your order status is now ${parsed.data.orderStatus}.`,
        link: `/orders/${order.id}`,
      });
    }
  })();

  recordAuditLog({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    action: 'ORDER_STATUS_UPDATED',
    entityType: 'Order',
    entityId: order.id,
    details: `${order.order_number} -> ${parsed.data.orderStatus}`,
    ip: req.ip,
  });

  res.json({ success: true, message: 'Order status updated.', data: null, errors: null });
});

adminRouter.put('/orders/:id/payment-status', (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      paymentStatus: z.enum(['Pending', 'Processing', 'Paid', 'Failed', 'Cancelled', 'Refunded']),
      receiptNumber: z.string().trim().max(60).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid payment status', data: null, errors: null });
    return;
  }

  const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(req.params.id) as any;
  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found', data: null, errors: null });
    return;
  }

  const ts = nowIso();
  db.transaction(() => {
    db.prepare(`UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?`).run(parsed.data.paymentStatus, ts, order.id);
    if (parsed.data.paymentStatus === 'Paid' && ['Pending', 'AwaitingPayment'].includes(order.order_status)) {
      db.prepare(`UPDATE orders SET order_status = 'Paid', updated_at = ? WHERE id = ?`).run(ts, order.id);
      db.prepare(`INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?, ?, 'Paid', 'Payment confirmed by administrator.', ?, ?)`).run(
        uid(),
        order.id,
        req.user!.sub,
        ts
      );
    }
    db.prepare(
      `UPDATE payments SET status = ?, mpesa_receipt_number = COALESCE(?, mpesa_receipt_number), paid_at = CASE WHEN ? = 'Paid' THEN ? ELSE paid_at END, updated_at = ? WHERE order_id = ?`
    ).run(parsed.data.paymentStatus, parsed.data.receiptNumber ?? null, parsed.data.paymentStatus, ts, ts, order.id);
  })();

  recordAuditLog({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    action: 'PAYMENT_STATUS_UPDATED',
    entityType: 'Order',
    entityId: order.id,
    details: `${order.order_number} payment -> ${parsed.data.paymentStatus}`,
    ip: req.ip,
  });

  res.json({ success: true, message: 'Payment status updated.', data: null, errors: null });
});

adminRouter.put('/orders/:id/notes', (req, res) => {
  const parsed = z.object({ internalNotes: z.string().max(1000) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid notes', data: null, errors: null });
    return;
  }
  db.prepare(`UPDATE orders SET internal_notes = ?, updated_at = ? WHERE id = ?`).run(parsed.data.internalNotes, nowIso(), req.params.id);
  res.json({ success: true, message: 'Internal notes saved.', data: null, errors: null });
});

// CUSTOMERS MANAGEMENT (Never exposes password_hash!)
adminRouter.get('/customers', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const where = [`u.role = 'Customer'`];
  const params: any[] = [];
  if (q) {
    where.push(`(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)`);
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.status, u.email_verified, u.created_at,
              COUNT(o.id) AS order_count,
              COALESCE(SUM(CASE WHEN o.order_status NOT IN ('Cancelled', 'Refunded') THEN o.total_amount ELSE 0 END), 0) AS total_spent
       FROM users u
       LEFT JOIN orders o ON o.user_id = u.id
       WHERE ${where.join(' AND ')}
       GROUP BY u.id
       ORDER BY u.created_at DESC`
    )
    .all(...params);

  res.json({ success: true, message: 'Customers retrieved', data: rows, errors: null });
});

adminRouter.get('/customers/:id', (req, res) => {
  const customer = db
    .prepare(`SELECT id, name, email, phone, status, email_verified, created_at FROM users WHERE id = ? AND role = 'Customer'`)
    .get(req.params.id);
  if (!customer) {
    res.status(404).json({ success: false, message: 'Customer not found', data: null, errors: null });
    return;
  }
  const orders = db.prepare(`SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC`).all(req.params.id);
  const addresses = db.prepare(`SELECT * FROM addresses WHERE user_id = ?`).all(req.params.id);
  res.json({ success: true, message: 'Customer profile retrieved', data: { customer, orders, addresses }, errors: null });
});

adminRouter.put('/customers/:id/status', (req: AuthenticatedRequest, res) => {
  const parsed = z.object({ status: z.enum(['Active', 'Suspended']) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid status', data: null, errors: null });
    return;
  }
  db.prepare(`UPDATE users SET status = ?, updated_at = ? WHERE id = ? AND role = 'Customer'`).run(
    parsed.data.status,
    nowIso(),
    req.params.id
  );
  recordAuditLog({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    action: 'CUSTOMER_STATUS_UPDATED',
    entityType: 'User',
    entityId: req.params.id,
    details: `Customer status set to ${parsed.data.status}`,
    ip: req.ip,
  });
  res.json({ success: true, message: `Customer status updated to ${parsed.data.status}.`, data: null, errors: null });
});

// PAYMENTS RECONCILIATION
adminRouter.get('/payments', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, o.order_number, o.customer_name, o.customer_email
       FROM payments p JOIN orders o ON o.id = p.order_id
       ORDER BY p.created_at DESC`
    )
    .all();
  res.json({ success: true, message: 'Payments retrieved', data: rows, errors: null });
});

adminRouter.post('/payments/:id/reconcile', (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      status: z.enum(['Paid', 'Failed', 'Refunded']),
      receiptNumber: z.string().trim().max(60).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid reconciliation request', data: null, errors: null });
    return;
  }

  const payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(req.params.id) as any;
  if (!payment) {
    res.status(404).json({ success: false, message: 'Payment not found', data: null, errors: null });
    return;
  }

  const ts = nowIso();
  const receipt = parsed.data.receiptNumber || payment.mpesa_receipt_number || `RECON-${Date.now().toString().slice(-6)}`;
  db.transaction(() => {
    db.prepare(`UPDATE payments SET status = ?, mpesa_receipt_number = ?, paid_at = CASE WHEN ? = 'Paid' THEN ? ELSE paid_at END, updated_at = ? WHERE id = ?`).run(
      parsed.data.status,
      receipt,
      parsed.data.status,
      ts,
      ts,
      payment.id
    );
    const nextOrderStatus = parsed.data.status === 'Paid' ? 'Paid' : parsed.data.status === 'Refunded' ? 'Refunded' : 'AwaitingPayment';
    db.prepare(`UPDATE orders SET payment_status = ?, order_status = ?, updated_at = ? WHERE id = ?`).run(
      parsed.data.status,
      nextOrderStatus,
      ts,
      payment.order_id
    );
    db.prepare(`INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      uid(),
      payment.order_id,
      nextOrderStatus,
      `Payment reconciled as ${parsed.data.status} (${receipt}) by admin.`,
      req.user!.sub,
      ts
    );
  })();

  recordAuditLog({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    action: 'PAYMENT_RECONCILED',
    entityType: 'Payment',
    entityId: payment.id,
    details: `Marked ${parsed.data.status} (${receipt})`,
    ip: req.ip,
  });

  res.json({ success: true, message: 'Payment reconciled.', data: null, errors: null });
});

// COUPONS
adminRouter.get('/coupons', (_req, res) => {
  res.json({ success: true, message: 'Coupons retrieved', data: db.prepare(`SELECT * FROM coupons ORDER BY created_at DESC`).all(), errors: null });
});

const couponSchema = z.object({
  code: z.string().trim().min(2).max(40).transform((s) => s.toUpperCase()),
  description: z.string().trim().max(200).optional(),
  discountType: z.enum(['Percentage', 'Fixed']),
  discountValue: z.number().positive(),
  minPurchaseAmount: z.number().nonnegative().default(0),
  maxDiscountAmount: z.number().positive().nullable().optional(),
  usageLimit: z.number().int().positive().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});

adminRouter.post('/coupons', (req: AuthenticatedRequest, res) => {
  const parsed = couponSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Validation failed', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }
  const d = parsed.data;
  const id = uid();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO coupons (id, code, description, discount_type, discount_value, min_purchase_amount, max_discount_amount, usage_limit, expires_at, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    d.code,
    d.description ?? '',
    d.discountType,
    d.discountValue,
    d.minPurchaseAmount,
    d.maxDiscountAmount ?? null,
    d.usageLimit ?? null,
    d.expiresAt ?? null,
    d.isActive ? 1 : 0,
    ts,
    ts
  );
  recordAuditLog({ userId: req.user!.sub, userEmail: req.user!.email, action: 'COUPON_CREATED', entityType: 'Coupon', entityId: id, details: d.code, ip: req.ip });
  res.status(201).json({ success: true, message: 'Coupon created', data: { id }, errors: null });
});

adminRouter.put('/coupons/:id', (req, res) => {
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid request', data: null, errors: null });
    return;
  }
  db.prepare(`UPDATE coupons SET is_active = ?, updated_at = ? WHERE id = ?`).run(parsed.data.isActive ? 1 : 0, nowIso(), req.params.id);
  res.json({ success: true, message: 'Coupon updated', data: null, errors: null });
});

adminRouter.delete('/coupons/:id', (req, res) => {
  db.prepare(`DELETE FROM coupons WHERE id = ?`).run(req.params.id);
  res.json({ success: true, message: 'Coupon deleted', data: null, errors: null });
});

// REVIEWS MODERATION
adminRouter.get('/reviews', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT r.*, p.name AS product_name, u.name AS author_name, u.email AS author_email
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       JOIN users u ON u.id = r.user_id
       ORDER BY r.created_at DESC`
    )
    .all();
  res.json({ success: true, message: 'Reviews retrieved', data: rows, errors: null });
});

adminRouter.put('/reviews/:id/status', (req, res) => {
  const parsed = z.object({ status: z.enum(['Pending', 'Approved', 'Rejected']) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid review status', data: null, errors: null });
    return;
  }
  const rev = db.prepare(`SELECT product_id FROM reviews WHERE id = ?`).get(req.params.id) as { product_id: string } | undefined;
  if (!rev) {
    res.status(404).json({ success: false, message: 'Review not found', data: null, errors: null });
    return;
  }
  db.prepare(`UPDATE reviews SET status = ?, updated_at = ? WHERE id = ?`).run(parsed.data.status, nowIso(), req.params.id);
  recalculateProductRating(rev.product_id);
  res.json({ success: true, message: 'Review moderation updated', data: null, errors: null });
});

adminRouter.delete('/reviews/:id', (req, res) => {
  const rev = db.prepare(`SELECT product_id FROM reviews WHERE id = ?`).get(req.params.id) as { product_id: string } | undefined;
  if (rev) {
    db.prepare(`DELETE FROM reviews WHERE id = ?`).run(req.params.id);
    recalculateProductRating(rev.product_id);
  }
  res.json({ success: true, message: 'Review deleted', data: null, errors: null });
});

// SUPPORT TICKETS
adminRouter.get('/support', (_req, res) => {
  const tickets = db.prepare(`SELECT * FROM support_tickets ORDER BY updated_at DESC`).all() as any[];
  const enriched = tickets.map((t) => ({
    ...t,
    messages: db.prepare(`SELECT * FROM support_messages WHERE ticket_id = ? ORDER BY created_at ASC`).all(t.id),
  }));
  res.json({ success: true, message: 'Support tickets retrieved', data: enriched, errors: null });
});

adminRouter.post('/support/:id/reply', (req: AuthenticatedRequest, res) => {
  const parsed = z.object({ message: z.string().trim().min(2).max(2000), status: z.enum(['Open', 'InProgress', 'Resolved', 'Closed']).optional() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Reply cannot be empty', data: null, errors: null });
    return;
  }
  const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(req.params.id) as any;
  if (!ticket) {
    res.status(404).json({ success: false, message: 'Ticket not found', data: null, errors: null });
    return;
  }
  const ts = nowIso();
  db.prepare(`INSERT INTO support_messages (id, ticket_id, sender_id, sender_role, message, created_at) VALUES (?, ?, ?, 'Admin', ?, ?)`).run(
    uid(),
    ticket.id,
    req.user!.sub,
    parsed.data.message,
    ts
  );
  db.prepare(`UPDATE support_tickets SET status = COALESCE(?, status), updated_at = ? WHERE id = ?`).run(
    parsed.data.status ?? 'InProgress',
    ts,
    ticket.id
  );
  if (ticket.user_id) {
    createNotification({
      userId: ticket.user_id,
      type: 'Support',
      title: `Reply on ${ticket.ticket_number}`,
      message: `Tech-Nara Support replied to "${ticket.subject}".`,
      link: '/account/dashboard',
    });
  }
  res.json({ success: true, message: 'Support reply sent', data: null, errors: null });
});

// BANNERS & SETTINGS
adminRouter.get('/banners', (_req, res) => {
  res.json({ success: true, message: 'Banners retrieved', data: db.prepare(`SELECT * FROM banners ORDER BY sort_order ASC`).all(), errors: null });
});

adminRouter.put('/banners/:id', (req, res) => {
  const parsed = z.object({ title: z.string().min(2), subtitle: z.string().min(2), cta_label: z.string().min(2), cta_link: z.string().min(1), is_active: z.number() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid banner data', data: null, errors: null });
    return;
  }
  const d = parsed.data;
  db.prepare(`UPDATE banners SET title = ?, subtitle = ?, cta_label = ?, cta_link = ?, is_active = ? WHERE id = ?`).run(
    d.title,
    d.subtitle,
    d.cta_label,
    d.cta_link,
    d.is_active,
    req.params.id
  );
  res.json({ success: true, message: 'Banner updated', data: null, errors: null });
});

adminRouter.get('/settings', (_req, res) => {
  const rows = db.prepare(`SELECT setting_key, setting_value FROM admin_settings`).all() as { setting_key: string; setting_value: string }[];
  res.json({ success: true, message: 'Settings retrieved', data: Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value])), errors: null });
});

adminRouter.put('/settings', (req: AuthenticatedRequest, res) => {
  const parsed = z.record(z.string(), z.string()).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid settings payload', data: null, errors: null });
    return;
  }
  const ts = nowIso();
  const upsert = db.prepare(
    `INSERT INTO admin_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at`
  );
  db.transaction(() => {
    for (const [k, v] of Object.entries(parsed.data)) {
      upsert.run(k, v, ts);
    }
  })();
  recordAuditLog({ userId: req.user!.sub, userEmail: req.user!.email, action: 'SETTINGS_UPDATED', entityType: 'Settings', details: 'Store configuration updated', ip: req.ip });
  res.json({ success: true, message: 'Store settings saved.', data: null, errors: null });
});

// AUDIT LOGS
adminRouter.get('/audit-logs', (_req, res) => {
  const logs = db.prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 120`).all();
  res.json({ success: true, message: 'Audit logs retrieved', data: logs, errors: null });
});

// REPORTS & CSV EXPORTS
adminRouter.get('/reports/:type', (req, res) => {
  const type = req.params.type;
  const format = req.query.format === 'csv' ? 'csv' : 'json';

  if (type === 'sales' || type === 'orders') {
    const rows = db.prepare(`SELECT order_number, customer_name, customer_email, payment_method, payment_status, order_status, subtotal, discount_amount, shipping_cost, total_amount, created_at FROM orders ORDER BY created_at DESC`).all() as any[];
    if (format === 'csv') {
      const csv = toCsv(
        ['Order Number', 'Customer', 'Email', 'Payment Method', 'Payment Status', 'Order Status', 'Subtotal KES', 'Discount KES', 'Shipping KES', 'Total KES', 'Date'],
        rows.map((r) => [r.order_number, r.customer_name, r.customer_email, r.payment_method, r.payment_status, r.order_status, r.subtotal, r.discount_amount, r.shipping_cost, r.total_amount, r.created_at])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="technara-${type}-report.csv"`);
      res.send(csv);
      return;
    }
    res.json({ success: true, message: `${type} report generated`, data: rows, errors: null });
    return;
  }

  if (type === 'inventory') {
    const rows = db
      .prepare(`SELECT p.sku, p.name, c.name AS category, b.name AS brand, p.stock_quantity, p.stock_threshold, p.cost_price, p.price, p.status FROM products p JOIN categories c ON c.id = p.category_id JOIN brands b ON b.id = p.brand_id WHERE p.deleted_at IS NULL ORDER BY p.stock_quantity ASC`)
      .all() as any[];
    if (format === 'csv') {
      const csv = toCsv(
        ['SKU', 'Product', 'Category', 'Brand', 'Stock', 'Threshold', 'Cost KES', 'Price KES', 'Status'],
        rows.map((r) => [r.sku, r.name, r.category, r.brand, r.stock_quantity, r.stock_threshold, r.cost_price, r.price, r.status])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="technara-inventory-report.csv"');
      res.send(csv);
      return;
    }
    res.json({ success: true, message: 'Inventory report generated', data: rows, errors: null });
    return;
  }

  if (type === 'customers') {
    const rows = db
      .prepare(
        `SELECT u.name, u.email, u.phone, u.status, COUNT(o.id) AS orders, COALESCE(SUM(CASE WHEN o.order_status NOT IN ('Cancelled','Refunded') THEN o.total_amount ELSE 0 END), 0) AS total_spent, u.created_at
         FROM users u LEFT JOIN orders o ON o.user_id = u.id WHERE u.role = 'Customer' GROUP BY u.id ORDER BY total_spent DESC`
      )
      .all() as any[];
    if (format === 'csv') {
      const csv = toCsv(
        ['Name', 'Email', 'Phone', 'Status', 'Orders', 'Total Spent KES', 'Joined'],
        rows.map((r) => [r.name, r.email, r.phone, r.status, r.orders, r.total_spent, r.created_at])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="technara-customers-report.csv"');
      res.send(csv);
      return;
    }
    res.json({ success: true, message: 'Customer report generated', data: rows, errors: null });
    return;
  }

  res.status(404).json({ success: false, message: 'Unknown report type', data: null, errors: null });
});
