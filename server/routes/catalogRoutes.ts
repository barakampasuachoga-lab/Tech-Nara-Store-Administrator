import { Router } from 'express';
import { z } from 'zod';
import { db, uid, nowIso, recalculateProductRating } from '../db.ts';
import { requireAuth, type AuthenticatedRequest } from '../security.ts';

export const catalogRouter = Router();

function enrichProducts(rows: any[]): any[] {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');

  const images = db
    .prepare(`SELECT product_id, id, url, alt_text, is_primary, sort_order FROM product_images WHERE product_id IN (${placeholders}) ORDER BY is_primary DESC, sort_order ASC`)
    .all(...ids) as any[];

  const specs = db
    .prepare(`SELECT product_id, id, spec_key, spec_value, sort_order FROM product_specifications WHERE product_id IN (${placeholders}) ORDER BY sort_order ASC`)
    .all(...ids) as any[];

  const imgMap = new Map<string, any[]>();
  for (const img of images) {
    if (!imgMap.has(img.product_id)) imgMap.set(img.product_id, []);
    imgMap.get(img.product_id)!.push({
      id: img.id,
      url: img.url,
      altText: img.alt_text,
      isPrimary: Boolean(img.is_primary),
    });
  }

  const specMap = new Map<string, any[]>();
  for (const sp of specs) {
    if (!specMap.has(sp.product_id)) specMap.set(sp.product_id, []);
    specMap.get(sp.product_id)!.push({
      id: sp.id,
      key: sp.spec_key,
      value: sp.spec_value,
    });
  }

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    sku: r.sku,
    shortDescription: r.short_description,
    description: r.description,
    categoryId: r.category_id,
    categoryName: r.category_name,
    categorySlug: r.category_slug,
    brandId: r.brand_id,
    brandName: r.brand_name,
    brandSlug: r.brand_slug,
    price: r.price,
    discountPrice: r.discount_price,
    effectivePrice: r.discount_price ?? r.price,
    stockQuantity: r.stock_quantity,
    stockThreshold: r.stock_threshold,
    status: r.status,
    isFeatured: Boolean(r.is_featured),
    isNewArrival: Boolean(r.is_new_arrival),
    isBestSeller: Boolean(r.is_best_seller),
    ratingAverage: r.rating_average,
    reviewCount: r.review_count,
    salesCount: r.sales_count,
    images: imgMap.get(r.id) || [],
    specifications: specMap.get(r.id) || [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

const baseProductSelect = `
  SELECT p.*, c.name AS category_name, c.slug AS category_slug, b.name AS brand_name, b.slug AS brand_slug
  FROM products p
  JOIN categories c ON c.id = p.category_id
  JOIN brands b ON b.id = p.brand_id
`;

catalogRouter.get('/storefront/home', (_req, res) => {
  const banners = db.prepare(`SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC`).all();
  const settingsRows = db.prepare(`SELECT setting_key, setting_value FROM admin_settings`).all() as {
    setting_key: string;
    setting_value: string;
  }[];
  const settings = Object.fromEntries(settingsRows.map((s) => [s.setting_key, s.setting_value]));

  res.json({
    success: true,
    message: 'Storefront config retrieved',
    data: { banners, settings },
    errors: null,
  });
});

catalogRouter.get('/categories', (_req, res) => {
  const categories = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.status = 'Active' AND p.deleted_at IS NULL) AS product_count
       FROM categories c WHERE c.is_active = 1 ORDER BY c.display_order ASC, c.name ASC`
    )
    .all();

  res.json({
    success: true,
    message: 'Categories retrieved successfully',
    data: categories,
    errors: null,
  });
});

catalogRouter.get('/categories/:id', (req, res) => {
  const category = db.prepare(`SELECT * FROM categories WHERE id = ? OR slug = ?`).get(req.params.id, req.params.id);
  if (!category) {
    res.status(404).json({ success: false, message: 'Category not found', data: null, errors: null });
    return;
  }
  res.json({ success: true, message: 'Category retrieved', data: category, errors: null });
});

catalogRouter.get('/categories/:slug/products', (req, res) => {
  const rows = db
    .prepare(
      `${baseProductSelect}
       WHERE c.slug = ? AND p.status = 'Active' AND p.deleted_at IS NULL
       ORDER BY p.is_featured DESC, p.created_at DESC`
    )
    .all(req.params.slug);
  res.json({
    success: true,
    message: 'Category products retrieved',
    data: enrichProducts(rows),
    errors: null,
  });
});

catalogRouter.get('/brands', (_req, res) => {
  const brands = db
    .prepare(
      `SELECT b.*, (SELECT COUNT(*) FROM products p WHERE p.brand_id = b.id AND p.status = 'Active' AND p.deleted_at IS NULL) AS product_count
       FROM brands b WHERE b.is_active = 1 ORDER BY b.name ASC`
    )
    .all();
  res.json({ success: true, message: 'Brands retrieved', data: brands, errors: null });
});

catalogRouter.get('/products/featured', (_req, res) => {
  const rows = db
    .prepare(`${baseProductSelect} WHERE p.status = 'Active' AND p.deleted_at IS NULL AND p.is_featured = 1 ORDER BY p.sales_count DESC LIMIT 8`)
    .all();
  res.json({ success: true, message: 'Featured products retrieved', data: enrichProducts(rows), errors: null });
});

catalogRouter.get('/products/new-arrivals', (_req, res) => {
  const rows = db
    .prepare(`${baseProductSelect} WHERE p.status = 'Active' AND p.deleted_at IS NULL AND p.is_new_arrival = 1 ORDER BY p.created_at DESC LIMIT 8`)
    .all();
  res.json({ success: true, message: 'New arrivals retrieved', data: enrichProducts(rows), errors: null });
});

catalogRouter.get('/products/best-sellers', (_req, res) => {
  const rows = db
    .prepare(`${baseProductSelect} WHERE p.status = 'Active' AND p.deleted_at IS NULL ORDER BY p.sales_count DESC LIMIT 8`)
    .all();
  res.json({ success: true, message: 'Best sellers retrieved', data: enrichProducts(rows), errors: null });
});

catalogRouter.get('/products/search', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    res.json({ success: true, message: 'Search results', data: [], errors: null });
    return;
  }
  const like = `%${q}%`;
  const rows = db
    .prepare(
      `${baseProductSelect}
       WHERE p.status = 'Active' AND p.deleted_at IS NULL
         AND (p.name LIKE ? OR p.sku LIKE ? OR p.short_description LIKE ? OR b.name LIKE ? OR c.name LIKE ?)
       ORDER BY p.sales_count DESC LIMIT 20`
    )
    .all(like, like, like, like, like);
  res.json({ success: true, message: 'Search results retrieved', data: enrichProducts(rows), errors: null });
});

catalogRouter.get('/products', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));
  const offset = (page - 1) * limit;

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const brand = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
  const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== '' ? Number(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : null;
  const inStock = req.query.inStock === 'true';
  const dealsOnly = req.query.deals === 'true';
  const minRating = req.query.minRating ? Number(req.query.minRating) : null;
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';

  const where: string[] = [`p.status = 'Active'`, `p.deleted_at IS NULL`];
  const params: any[] = [];

  if (q) {
    const like = `%${q}%`;
    where.push(`(p.name LIKE ? OR p.sku LIKE ? OR p.short_description LIKE ? OR b.name LIKE ? OR c.name LIKE ?)`);
    params.push(like, like, like, like, like);
  }
  if (category) {
    where.push(`(c.slug = ? OR c.id = ?)`);
    params.push(category, category);
  }
  if (brand) {
    where.push(`(b.slug = ? OR b.id = ?)`);
    params.push(brand, brand);
  }
  if (minPrice !== null && !Number.isNaN(minPrice)) {
    where.push(`COALESCE(p.discount_price, p.price) >= ?`);
    params.push(minPrice);
  }
  if (maxPrice !== null && !Number.isNaN(maxPrice)) {
    where.push(`COALESCE(p.discount_price, p.price) <= ?`);
    params.push(maxPrice);
  }
  if (inStock) {
    where.push(`p.stock_quantity > 0`);
  }
  if (dealsOnly) {
    where.push(`p.discount_price IS NOT NULL AND p.discount_price < p.price`);
  }
  if (minRating !== null && !Number.isNaN(minRating)) {
    where.push(`p.rating_average >= ?`);
    params.push(minRating);
  }

  let orderBy = `p.is_featured DESC, p.sales_count DESC`;
  switch (sort) {
    case 'price_asc':
      orderBy = `COALESCE(p.discount_price, p.price) ASC`;
      break;
    case 'price_desc':
      orderBy = `COALESCE(p.discount_price, p.price) DESC`;
      break;
    case 'newest':
      orderBy = `p.is_new_arrival DESC, p.created_at DESC`;
      break;
    case 'popular':
      orderBy = `p.sales_count DESC`;
      break;
    case 'rating':
      orderBy = `p.rating_average DESC, p.review_count DESC`;
      break;
    default:
      orderBy = `p.is_featured DESC, p.sales_count DESC`;
  }

  const whereSql = where.join(' AND ');
  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS total FROM products p
       JOIN categories c ON c.id = p.category_id
       JOIN brands b ON b.id = p.brand_id
       WHERE ${whereSql}`
    )
    .get(...params) as { total: number };

  const rows = db
    .prepare(`${baseProductSelect} WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);

  res.json({
    success: true,
    message: 'Products retrieved successfully',
    data: {
      items: enrichProducts(rows),
      pagination: {
        page,
        limit,
        total: totalRow.total,
        totalPages: Math.max(1, Math.ceil(totalRow.total / limit)),
      },
    },
    errors: null,
  });
});

catalogRouter.get('/products/slug/:slug', (req, res) => {
  const row = db.prepare(`${baseProductSelect} WHERE p.slug = ? AND p.deleted_at IS NULL`).get(req.params.slug) as any;
  if (!row) {
    res.status(404).json({ success: false, message: 'Product not found', data: null, errors: null });
    return;
  }
  const [product] = enrichProducts([row]);
  const relatedRows = db
    .prepare(
      `${baseProductSelect}
       WHERE p.category_id = ? AND p.id != ? AND p.status = 'Active' AND p.deleted_at IS NULL
       ORDER BY p.sales_count DESC LIMIT 4`
    )
    .all(row.category_id, row.id);

  res.json({
    success: true,
    message: 'Product retrieved successfully',
    data: {
      product,
      related: enrichProducts(relatedRows),
    },
    errors: null,
  });
});

catalogRouter.get('/products/:id', (req, res) => {
  const row = db
    .prepare(`${baseProductSelect} WHERE (p.id = ? OR p.slug = ?) AND p.deleted_at IS NULL`)
    .get(req.params.id, req.params.id) as any;
  if (!row) {
    res.status(404).json({ success: false, message: 'Product not found', data: null, errors: null });
    return;
  }
  const [product] = enrichProducts([row]);
  res.json({ success: true, message: 'Product retrieved successfully', data: product, errors: null });
});

catalogRouter.get('/products/:id/reviews', (req, res) => {
  const reviews = db
    .prepare(
      `SELECT r.id, r.product_id, r.rating, r.title, r.comment, r.is_verified_purchase, r.created_at, u.name AS author_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.product_id = ? AND r.status = 'Approved'
       ORDER BY r.created_at DESC`
    )
    .all(req.params.id);

  res.json({
    success: true,
    message: 'Reviews retrieved',
    data: reviews,
    errors: null,
  });
});

catalogRouter.post('/products/:id/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      rating: z.number().int().min(1).max(5),
      title: z.string().trim().min(3).max(120),
      comment: z.string().trim().min(10).max(1500),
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

  const product = db.prepare(`SELECT id FROM products WHERE id = ? AND deleted_at IS NULL`).get(req.params.id);
  if (!product) {
    res.status(404).json({ success: false, message: 'Product not found', data: null, errors: null });
    return;
  }

  const existing = db
    .prepare(`SELECT id FROM reviews WHERE product_id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.sub);
  if (existing) {
    res.status(409).json({
      success: false,
      message: 'You have already reviewed this product.',
      data: null,
      errors: null,
    });
    return;
  }

  const purchased = db
    .prepare(
      `SELECT oi.id FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.user_id = ? AND oi.product_id = ? AND o.order_status IN ('Paid', 'Processing', 'ReadyForDispatch', 'Shipped', 'Delivered')
       LIMIT 1`
    )
    .get(req.user!.sub, req.params.id);

  if (!purchased) {
    res.status(403).json({
      success: false,
      message: 'Only customers with a confirmed purchase of this product can submit a review.',
      data: null,
      errors: null,
    });
    return;
  }

  const ts = nowIso();
  const revId = uid();
  db.prepare(
    `INSERT INTO reviews (id, product_id, user_id, rating, title, comment, status, is_verified_purchase, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'Approved', 1, ?, ?)`
  ).run(revId, req.params.id, req.user!.sub, parsed.data.rating, parsed.data.title, parsed.data.comment, ts, ts);

  recalculateProductRating(req.params.id);

  res.status(201).json({
    success: true,
    message: 'Thank you. Your verified review has been published.',
    data: { id: revId },
    errors: null,
  });
});
