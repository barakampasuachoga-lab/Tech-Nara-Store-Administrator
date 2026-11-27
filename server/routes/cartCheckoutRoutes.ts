import { Router } from 'express';
import { z } from 'zod';
import { db, uid, nowIso, createNotification, recordAuditLog } from '../db.ts';
import { optionalAuth, requireAuth, rateLimit, type AuthenticatedRequest } from '../security.ts';

export const cartCheckoutRouter = Router();

function getSettingNumber(key: string, fallback: number): number {
  const row = db.prepare(`SELECT setting_value FROM admin_settings WHERE setting_key = ?`).get(key) as
    | { setting_value: string }
    | undefined;
  if (!row) return fallback;
  const n = Number(row.setting_value);
  return Number.isFinite(n) ? n : fallback;
}

function getOrCreateCart(req: AuthenticatedRequest): string | null {
  const ts = nowIso();
  if (req.user?.sub) {
    const existing = db.prepare(`SELECT id FROM carts WHERE user_id = ?`).get(req.user.sub) as { id: string } | undefined;
    if (existing) return existing.id;
    const id = uid();
    db.prepare(`INSERT INTO carts (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)`).run(id, req.user.sub, ts, ts);
    return id;
  }
  if (req.guestId) {
    const existing = db.prepare(`SELECT id FROM carts WHERE guest_id = ?`).get(req.guestId) as { id: string } | undefined;
    if (existing) return existing.id;
    const id = uid();
    db.prepare(`INSERT INTO carts (id, guest_id, created_at, updated_at) VALUES (?, ?, ?, ?)`).run(id, req.guestId, ts, ts);
    return id;
  }
  return null;
}

function computeCartPayload(cartId: string | null) {
  if (!cartId) {
    return { items: [], itemCount: 0, subtotal: 0, estimatedShipping: 0, freeShippingThreshold: getSettingNumber('free_shipping_threshold', 25000) };
  }

  const rows = db
    .prepare(
      `SELECT ci.id, ci.quantity, p.id AS product_id, p.name, p.slug, p.sku, p.price, p.discount_price,
              p.stock_quantity, p.status, p.category_id,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS image_url
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       WHERE ci.cart_id = ? AND p.deleted_at IS NULL`
    )
    .all(cartId) as any[];

  const items = rows.map((r) => {
    const unitPrice = r.discount_price ?? r.price;
    return {
      id: r.id,
      productId: r.product_id,
      name: r.name,
      slug: r.slug,
      sku: r.sku,
      price: r.price,
      discountPrice: r.discount_price,
      unitPrice,
      quantity: r.quantity,
      lineTotal: unitPrice * r.quantity,
      stockQuantity: r.stock_quantity,
      status: r.status,
      categoryId: r.category_id,
      imageUrl: r.image_url,
    };
  });

  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const threshold = getSettingNumber('free_shipping_threshold', 25000);
  const stdFee = getSettingNumber('standard_shipping_fee', 350);
  const estimatedShipping = subtotal === 0 || subtotal >= threshold ? 0 : stdFee;

  return {
    items,
    itemCount,
    subtotal,
    estimatedShipping,
    freeShippingThreshold: threshold,
  };
}

function evaluateCoupon(codeRaw: string, items: { productId: string; categoryId: string; lineTotal: number }[], subtotal: number) {
  const code = codeRaw.trim().toUpperCase();
  const coupon = db.prepare(`SELECT * FROM coupons WHERE UPPER(code) = ?`).get(code) as any;
  if (!coupon || !coupon.is_active) {
    return { valid: false, message: 'Coupon code is invalid or inactive.', discountAmount: 0, coupon: null };
  }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
    return { valid: false, message: 'This coupon has expired.', discountAmount: 0, coupon: null };
  }
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return { valid: false, message: 'This coupon has reached its maximum usage limit.', discountAmount: 0, coupon: null };
  }
  if (subtotal < (coupon.min_purchase_amount || 0)) {
    return {
      valid: false,
      message: `Minimum order of KES ${Number(coupon.min_purchase_amount).toLocaleString()} required for this coupon.`,
      discountAmount: 0,
      coupon: null,
    };
  }

  let eligibleTotal = subtotal;
  if (coupon.product_id) {
    eligibleTotal = items.filter((i) => i.productId === coupon.product_id).reduce((s, i) => s + i.lineTotal, 0);
  } else if (coupon.category_id) {
    eligibleTotal = items.filter((i) => i.categoryId === coupon.category_id).reduce((s, i) => s + i.lineTotal, 0);
  }

  if (eligibleTotal <= 0) {
    return { valid: false, message: 'No items in your cart qualify for this coupon.', discountAmount: 0, coupon: null };
  }

  let discount =
    coupon.discount_type === 'Percentage'
      ? Math.round((eligibleTotal * coupon.discount_value) / 100)
      : Math.min(eligibleTotal, coupon.discount_value);

  if (coupon.max_discount_amount !== null && discount > coupon.max_discount_amount) {
    discount = coupon.max_discount_amount;
  }

  return {
    valid: true,
    message: `Coupon ${coupon.code} applied.`,
    discountAmount: Math.min(subtotal, Math.max(0, discount)),
    coupon,
  };
}

// CART ROUTES
cartCheckoutRouter.get('/cart', optionalAuth, (req: AuthenticatedRequest, res) => {
  const cartId = getOrCreateCart(req);
  res.json({
    success: true,
    message: 'Cart retrieved',
    data: computeCartPayload(cartId),
    errors: null,
  });
});

cartCheckoutRouter.post('/cart/items', optionalAuth, (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      productId: z.string().min(1),
      quantity: z.number().int().min(1).max(50).default(1),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid cart item payload', data: null, errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const cartId = getOrCreateCart(req);
  if (!cartId) {
    res.status(400).json({ success: false, message: 'Missing cart session identifier', data: null, errors: null });
    return;
  }

  const product = db
    .prepare(`SELECT id, name, stock_quantity, status FROM products WHERE id = ? AND deleted_at IS NULL`)
    .get(parsed.data.productId) as any;

  if (!product || product.status !== 'Active') {
    res.status(404).json({ success: false, message: 'Product is not available for purchase.', data: null, errors: null });
    return;
  }

  const existingItem = db
    .prepare(`SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ?`)
    .get(cartId, product.id) as { id: string; quantity: number } | undefined;

  const targetQty = (existingItem?.quantity || 0) + parsed.data.quantity;
  if (targetQty > product.stock_quantity) {
    res.status(409).json({
      success: false,
      message: `Only ${product.stock_quantity} unit(s) of ${product.name} available in stock.`,
      data: null,
      errors: null,
    });
    return;
  }

  const ts = nowIso();
  if (existingItem) {
    db.prepare(`UPDATE cart_items SET quantity = ?, updated_at = ? WHERE id = ?`).run(targetQty, ts, existingItem.id);
  } else {
    db.prepare(`INSERT INTO cart_items (id, cart_id, product_id, quantity, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      uid(),
      cartId,
      product.id,
      parsed.data.quantity,
      ts,
      ts
    );
  }

  res.json({
    success: true,
    message: `${product.name} added to cart`,
    data: computeCartPayload(cartId),
    errors: null,
  });
});

cartCheckoutRouter.put('/cart/items/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
  const parsed = z.object({ quantity: z.number().int().min(1).max(50) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Quantity must be between 1 and 50', data: null, errors: null });
    return;
  }

  const cartId = getOrCreateCart(req);
  if (!cartId) {
    res.status(400).json({ success: false, message: 'Cart not found', data: null, errors: null });
    return;
  }

  const item = db
    .prepare(
      `SELECT ci.id, p.name, p.stock_quantity FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.id = ? AND ci.cart_id = ?`
    )
    .get(req.params.id, cartId) as any;

  if (!item) {
    res.status(404).json({ success: false, message: 'Cart item not found', data: null, errors: null });
    return;
  }

  if (parsed.data.quantity > item.stock_quantity) {
    res.status(409).json({
      success: false,
      message: `Only ${item.stock_quantity} unit(s) of ${item.name} available.`,
      data: null,
      errors: null,
    });
    return;
  }

  db.prepare(`UPDATE cart_items SET quantity = ?, updated_at = ? WHERE id = ?`).run(parsed.data.quantity, nowIso(), item.id);
  res.json({ success: true, message: 'Cart updated', data: computeCartPayload(cartId), errors: null });
});

cartCheckoutRouter.delete('/cart/items/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
  const cartId = getOrCreateCart(req);
  if (!cartId) {
    res.status(400).json({ success: false, message: 'Cart not found', data: null, errors: null });
    return;
  }
  db.prepare(`DELETE FROM cart_items WHERE id = ? AND cart_id = ?`).run(req.params.id, cartId);
  res.json({ success: true, message: 'Item removed from cart', data: computeCartPayload(cartId), errors: null });
});

cartCheckoutRouter.delete('/cart', optionalAuth, (req: AuthenticatedRequest, res) => {
  const cartId = getOrCreateCart(req);
  if (cartId) {
    db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(cartId);
  }
  res.json({ success: true, message: 'Cart cleared', data: computeCartPayload(cartId), errors: null });
});

// WISHLIST ROUTES
cartCheckoutRouter.get('/wishlist', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT w.id AS wishlist_id, w.created_at AS added_at, p.*, c.name AS category_name, b.name AS brand_name,
              (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS image_url
       FROM wishlists w
       JOIN products p ON p.id = w.product_id
       JOIN categories c ON c.id = p.category_id
       JOIN brands b ON b.id = p.brand_id
       WHERE w.user_id = ? AND p.deleted_at IS NULL
       ORDER BY w.created_at DESC`
    )
    .all(req.user!.sub);

  res.json({ success: true, message: 'Wishlist retrieved', data: rows, errors: null });
});

cartCheckoutRouter.post('/wishlist/items', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = z.object({ productId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid product ID', data: null, errors: null });
    return;
  }
  const prod = db.prepare(`SELECT id FROM products WHERE id = ? AND deleted_at IS NULL`).get(parsed.data.productId);
  if (!prod) {
    res.status(404).json({ success: false, message: 'Product not found', data: null, errors: null });
    return;
  }
  db.prepare(`INSERT OR IGNORE INTO wishlists (id, user_id, product_id, created_at) VALUES (?, ?, ?, ?)`).run(
    uid(),
    req.user!.sub,
    parsed.data.productId,
    nowIso()
  );
  res.status(201).json({ success: true, message: 'Added to wishlist', data: null, errors: null });
});

cartCheckoutRouter.delete('/wishlist/items/:productId', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare(`DELETE FROM wishlists WHERE user_id = ? AND product_id = ?`).run(req.user!.sub, req.params.productId);
  res.json({ success: true, message: 'Removed from wishlist', data: null, errors: null });
});

// COUPON VALIDATION
cartCheckoutRouter.post('/checkout/validate-coupon', optionalAuth, (req: AuthenticatedRequest, res) => {
  const parsed = z.object({ code: z.string().trim().min(2).max(40) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Enter a valid coupon code.', data: null, errors: null });
    return;
  }
  const cartId = getOrCreateCart(req);
  const cart = computeCartPayload(cartId);
  if (cart.items.length === 0) {
    res.status(400).json({ success: false, message: 'Your cart is empty.', data: null, errors: null });
    return;
  }

  const result = evaluateCoupon(parsed.data.code, cart.items, cart.subtotal);
  if (!result.valid) {
    res.status(400).json({ success: false, message: result.message, data: null, errors: null });
    return;
  }

  res.json({
    success: true,
    message: result.message,
    data: {
      code: result.coupon.code,
      description: result.coupon.description,
      discountAmount: result.discountAmount,
    },
    errors: null,
  });
});

// CHECKOUT (SERVER-AUTHORITATIVE ATOMIC TRANSACTION)
const checkoutSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().min(9).max(24),
  county: z.string().trim().min(2).max(60),
  town: z.string().trim().min(2).max(80),
  estate: z.string().trim().max(80).optional(),
  street: z.string().trim().min(2).max(150),
  building: z.string().trim().max(100).optional(),
  instructions: z.string().trim().max(300).optional(),
  deliveryMethod: z.enum(['Standard', 'Express', 'Pickup']),
  paymentMethod: z.enum(['M-Pesa', 'Cash on Delivery', 'Bank Transfer', 'Card']),
  couponCode: z.string().trim().max(40).optional(),
});

cartCheckoutRouter.post('/checkout', optionalAuth, rateLimit(15, 60_000), (req: AuthenticatedRequest, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Please review your delivery and payment details.',
      data: null,
      errors: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const cartId = getOrCreateCart(req);
  if (!cartId) {
    res.status(400).json({ success: false, message: 'No active cart found.', data: null, errors: null });
    return;
  }

  const data = parsed.data;
  const ts = nowIso();

  try {
    const createdOrder = db.transaction(() => {
      const cartItems = db
        .prepare(
          `SELECT ci.product_id, ci.quantity, p.name, p.sku, p.price, p.discount_price, p.stock_quantity, p.stock_threshold, p.status, p.category_id,
                  (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS image_url
           FROM cart_items ci
           JOIN products p ON p.id = ci.product_id
           WHERE ci.cart_id = ? AND p.deleted_at IS NULL`
        )
        .all(cartId) as any[];

      if (cartItems.length === 0) {
        throw new Error('EMPTY_CART');
      }

      for (const item of cartItems) {
        if (item.status !== 'Active') {
          throw new Error(`UNAVAILABLE:${item.name}`);
        }
        if (item.quantity > item.stock_quantity) {
          throw new Error(`OUT_OF_STOCK:${item.name}:${item.stock_quantity}`);
        }
      }

      const subtotal = cartItems.reduce((s, item) => s + (item.discount_price ?? item.price) * item.quantity, 0);

      // Compute shipping strictly server-side
      const freeThreshold = getSettingNumber('free_shipping_threshold', 25000);
      const stdFee = getSettingNumber('standard_shipping_fee', 350);
      const expFee = getSettingNumber('express_shipping_fee', 850);
      let shippingCost = 0;
      if (data.deliveryMethod === 'Standard') {
        shippingCost = subtotal >= freeThreshold ? 0 : stdFee;
      } else if (data.deliveryMethod === 'Express') {
        shippingCost = expFee;
      } else {
        shippingCost = 0;
      }

      // Evaluate coupon strictly server-side
      let discountAmount = 0;
      let appliedCouponId: string | null = null;
      let appliedCouponCode: string | null = null;

      if (data.couponCode) {
        const evalRes = evaluateCoupon(
          data.couponCode,
          cartItems.map((i) => ({
            productId: i.product_id,
            categoryId: i.category_id,
            lineTotal: (i.discount_price ?? i.price) * i.quantity,
          })),
          subtotal
        );
        if (!evalRes.valid) {
          throw new Error(`COUPON_INVALID:${evalRes.message}`);
        }
        discountAmount = evalRes.discountAmount;
        appliedCouponId = evalRes.coupon.id;
        appliedCouponCode = evalRes.coupon.code;
      }

      const taxRate = getSettingNumber('tax_rate_percent', 0);
      const taxable = Math.max(0, subtotal - discountAmount);
      const taxAmount = Math.round((taxable * taxRate) / 100);
      const totalAmount = Math.max(0, taxable + shippingCost + taxAmount);

      const orderId = uid();
      const orderNumSuffix = Math.floor(100000 + Math.random() * 900000);
      const orderNumber = `TN-${new Date().getFullYear()}-${orderNumSuffix}`;
      const initialOrderStatus = data.paymentMethod === 'Cash on Delivery' ? 'Processing' : 'AwaitingPayment';

      db.prepare(
        `INSERT INTO orders (
          id, order_number, user_id, customer_name, customer_email, customer_phone,
          shipping_county, shipping_town, shipping_estate, shipping_street, shipping_building, shipping_instructions,
          delivery_method, payment_method, payment_status, order_status,
          subtotal, discount_amount, coupon_code, shipping_cost, tax_amount, total_amount, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        orderId,
        orderNumber,
        req.user?.sub ?? null,
        data.fullName,
        data.email,
        data.phone,
        data.county,
        data.town,
        data.estate ?? null,
        data.street,
        data.building ?? null,
        data.instructions ?? null,
        data.deliveryMethod,
        data.paymentMethod,
        initialOrderStatus,
        subtotal,
        discountAmount,
        appliedCouponCode,
        shippingCost,
        taxAmount,
        totalAmount,
        ts,
        ts
      );

      const insItem = db.prepare(
        `INSERT INTO order_items (id, order_id, product_id, product_name, product_sku, product_image, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const updStock = db.prepare(
        `UPDATE products SET stock_quantity = ?, sales_count = sales_count + ?, status = CASE WHEN ? <= 0 THEN 'OutOfStock' ELSE status END, updated_at = ? WHERE id = ?`
      );
      const insMov = db.prepare(
        `INSERT INTO inventory_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, reference_id, notes, created_by, created_at)
         VALUES (?, ?, 'Sale', ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const item of cartItems) {
        const unitPrice = item.discount_price ?? item.price;
        insItem.run(uid(), orderId, item.product_id, item.name, item.sku, item.image_url, unitPrice, item.quantity, unitPrice * item.quantity);

        const newStock = item.stock_quantity - item.quantity;
        updStock.run(newStock, item.quantity, newStock, ts, item.product_id);
        insMov.run(
          uid(),
          item.product_id,
          -item.quantity,
          item.stock_quantity,
          newStock,
          orderId,
          `Reserved for order ${orderNumber}`,
          req.user?.sub ?? null,
          ts
        );
      }

      if (appliedCouponId) {
        db.prepare(`UPDATE coupons SET used_count = used_count + 1, updated_at = ? WHERE id = ?`).run(ts, appliedCouponId);
        db.prepare(`INSERT INTO coupon_usages (id, coupon_id, user_id, order_id, discount_applied, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
          uid(),
          appliedCouponId,
          req.user?.sub ?? null,
          orderId,
          discountAmount,
          ts
        );
      }

      db.prepare(`INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
        uid(),
        orderId,
        initialOrderStatus,
        data.paymentMethod === 'Cash on Delivery' ? 'Order confirmed for Cash on Delivery.' : `Order placed awaiting ${data.paymentMethod} confirmation.`,
        req.user?.sub ?? null,
        ts
      );

      const paymentId = uid();
      db.prepare(
        `INSERT INTO payments (id, order_id, user_id, method, amount, currency, status, phone_number, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'KES', 'Pending', ?, ?, ?)`
      ).run(paymentId, orderId, req.user?.sub ?? null, data.paymentMethod, totalAmount, data.phone, ts, ts);

      db.prepare(`DELETE FROM cart_items WHERE cart_id = ?`).run(cartId);

      if (req.user?.sub) {
        createNotification({
          userId: req.user.sub,
          type: 'Order',
          title: `Order ${orderNumber} Placed`,
          message: `Your order of KES ${totalAmount.toLocaleString()} has been received.`,
          link: `/orders/${orderId}`,
        });
      }

      return {
        orderId,
        orderNumber,
        paymentId,
        subtotal,
        discountAmount,
        shippingCost,
        taxAmount,
        totalAmount,
        paymentMethod: data.paymentMethod,
        paymentStatus: 'Pending',
        orderStatus: initialOrderStatus,
      };
    })();

    recordAuditLog({
      userId: req.user?.sub ?? null,
      userEmail: data.email,
      action: 'ORDER_PLACED',
      entityType: 'Order',
      entityId: createdOrder.orderId,
      details: `Order ${createdOrder.orderNumber} totaling KES ${createdOrder.totalAmount}`,
      ip: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Order created successfully.',
      data: createdOrder,
      errors: null,
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg === 'EMPTY_CART') {
      res.status(400).json({ success: false, message: 'Your cart is empty.', data: null, errors: null });
      return;
    }
    if (msg.startsWith('UNAVAILABLE:')) {
      res.status(409).json({ success: false, message: `${msg.split(':')[1]} is no longer available.`, data: null, errors: null });
      return;
    }
    if (msg.startsWith('OUT_OF_STOCK:')) {
      const [, name, avail] = msg.split(':');
      res.status(409).json({ success: false, message: `Insufficient stock for ${name}. Only ${avail} left.`, data: null, errors: null });
      return;
    }
    if (msg.startsWith('COUPON_INVALID:')) {
      res.status(400).json({ success: false, message: msg.slice('COUPON_INVALID:'.length), data: null, errors: null });
      return;
    }
    res.status(500).json({ success: false, message: 'Unable to complete checkout right now.', data: null, errors: null });
  }
});

// ORDERS (Customer)
cartCheckoutRouter.get('/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  const orders = db
    .prepare(`SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC`)
    .all(req.user!.sub) as any[];

  const enriched = orders.map((o) => {
    const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(o.id);
    const payment = db.prepare(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`).get(o.id);
    return { ...o, items, payment };
  });

  res.json({ success: true, message: 'Orders retrieved', data: enriched, errors: null });
});

cartCheckoutRouter.get('/orders/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
  const order = db
    .prepare(`SELECT * FROM orders WHERE id = ? OR order_number = ?`)
    .get(req.params.id, req.params.id) as any;

  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found', data: null, errors: null });
    return;
  }

  if (order.user_id && req.user?.sub !== order.user_id && req.user?.role !== 'Admin') {
    res.status(403).json({ success: false, message: 'Access denied to this order.', data: null, errors: null });
    return;
  }

  const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(order.id);
  const history = db.prepare(`SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC`).all(order.id);
  const payment = db.prepare(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`).get(order.id);

  res.json({
    success: true,
    message: 'Order retrieved',
    data: { ...order, items, history, payment },
    errors: null,
  });
});

cartCheckoutRouter.get('/orders/:id/tracking', optionalAuth, (req: AuthenticatedRequest, res) => {
  const order = db.prepare(`SELECT id, order_number, order_status, payment_status, delivery_method, created_at, updated_at, user_id FROM orders WHERE id = ? OR order_number = ?`).get(req.params.id, req.params.id) as any;
  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found', data: null, errors: null });
    return;
  }
  if (order.user_id && req.user?.sub !== order.user_id && req.user?.role !== 'Admin') {
    res.status(403).json({ success: false, message: 'Access denied', data: null, errors: null });
    return;
  }
  const history = db.prepare(`SELECT status, note, created_at FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC`).all(order.id);
  res.json({ success: true, message: 'Tracking retrieved', data: { order, history }, errors: null });
});

cartCheckoutRouter.post('/orders/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
  const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(req.params.id) as any;
  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found', data: null, errors: null });
    return;
  }
  if (order.user_id !== req.user!.sub && req.user!.role !== 'Admin') {
    res.status(403).json({ success: false, message: 'Not authorized to cancel this order.', data: null, errors: null });
    return;
  }
  if (!['Pending', 'AwaitingPayment', 'Paid', 'Processing'].includes(order.order_status)) {
    res.status(409).json({
      success: false,
      message: `Orders in '${order.order_status}' status cannot be cancelled directly.`,
      data: null,
      errors: null,
    });
    return;
  }

  const ts = nowIso();
  db.transaction(() => {
    db.prepare(`UPDATE orders SET order_status = 'Cancelled', updated_at = ? WHERE id = ?`).run(ts, order.id);
    db.prepare(`INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?, ?, 'Cancelled', 'Cancelled by customer.', ?, ?)`).run(
      uid(),
      order.id,
      req.user!.sub,
      ts
    );

    const items = db.prepare(`SELECT product_id, quantity FROM order_items WHERE order_id = ?`).all(order.id) as any[];
    for (const item of items) {
      if (!item.product_id) continue;
      const prod = db.prepare(`SELECT stock_quantity, status FROM products WHERE id = ?`).get(item.product_id) as any;
      if (prod) {
        const nextStock = prod.stock_quantity + item.quantity;
        db.prepare(`UPDATE products SET stock_quantity = ?, status = CASE WHEN status = 'OutOfStock' AND ? > 0 THEN 'Active' ELSE status END, updated_at = ? WHERE id = ?`).run(
          nextStock,
          nextStock,
          ts,
          item.product_id
        );
        db.prepare(
          `INSERT INTO inventory_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, reference_id, notes, created_by, created_at)
           VALUES (?, ?, 'Return', ?, ?, ?, ?, ?, ?, ?)`
        ).run(uid(), item.product_id, item.quantity, prod.stock_quantity, nextStock, order.id, `Restocked from cancelled order ${order.order_number}`, req.user!.sub, ts);
      }
    }
  })();

  createNotification({
    userId: order.user_id || req.user!.sub,
    type: 'Order',
    title: `Order ${order.order_number} Cancelled`,
    message: 'Your order has been cancelled and reserved inventory has been released.',
    link: `/orders/${order.id}`,
  });

  res.json({ success: true, message: 'Order cancelled and stock restored.', data: null, errors: null });
});

// PAYMENTS & SAFARICOM DARAJA M-PESA STK PUSH
function normalizeKenyanPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) return `254${digits}`;
  return digits;
}

cartCheckoutRouter.post('/payments/initiate', optionalAuth, rateLimit(10, 60_000), async (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      orderId: z.string().min(1),
      phoneNumber: z.string().trim().min(9).max(20).optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid payment initiation request.', data: null, errors: null });
    return;
  }

  const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(parsed.data.orderId) as any;
  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found.', data: null, errors: null });
    return;
  }

  if (order.payment_status === 'Paid') {
    res.status(409).json({ success: false, message: 'This order has already been paid.', data: null, errors: null });
    return;
  }

  const payment = db.prepare(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`).get(order.id) as any;
  if (!payment) {
    res.status(404).json({ success: false, message: 'Payment record not found.', data: null, errors: null });
    return;
  }

  const msisdn = normalizeKenyanPhone(parsed.data.phoneNumber || order.customer_phone);
  const ts = nowIso();

  const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();
  const shortcode = process.env.MPESA_SHORTCODE?.trim() || '174379';
  const passkey = process.env.MPESA_PASSKEY?.trim();
  const callbackUrl = process.env.MPESA_CALLBACK_URL?.trim() || `${process.env.APP_URL || 'http://localhost:3000'}/api/v1/payments/mpesa/callback`;

  let merchantRequestId = `TN-MR-${Date.now()}`;
  let checkoutRequestId = `ws_CO_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
  let providerMode: 'live_daraja' | 'sandbox_simulation' = 'sandbox_simulation';
  let customerMessage = 'STK Push prompt initiated in Safaricom Sandbox mode. Confirm on your device or verify callback below.';

  // If Daraja credentials are provided in env, invoke real Daraja OAuth + STK Push
  if (consumerKey && consumerSecret && passkey && order.payment_method === 'M-Pesa') {
    try {
      const base = process.env.MPESA_ENV === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';
      const authHeader = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
      const tokenResp = await fetch(`${base}/oauth/v1/generate?grant_type=client_credentials`, {
        headers: { Authorization: `Basic ${authHeader}` },
      });
      if (tokenResp.ok) {
        const tokenJson = (await tokenResp.json()) as { access_token?: string };
        if (tokenJson.access_token) {
          const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
          const password = Buffer.from(`${shortcode}${passkey}${stamp}`).toString('base64');
          const stkResp = await fetch(`${base}/mpesa/stkpush/v1/processrequest`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${tokenJson.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              BusinessShortCode: shortcode,
              Password: password,
              Timestamp: stamp,
              TransactionType: 'CustomerPayBillOnline',
              Amount: Math.ceil(order.total_amount),
              PartyA: msisdn,
              PartyB: shortcode,
              PhoneNumber: msisdn,
              CallBackURL: callbackUrl,
              AccountReference: order.order_number,
              TransactionDesc: `Tech-Nara Order ${order.order_number}`,
            }),
          });
          if (stkResp.ok) {
            const stkJson = (await stkResp.json()) as any;
            merchantRequestId = stkJson.MerchantRequestID || merchantRequestId;
            checkoutRequestId = stkJson.CheckoutRequestID || checkoutRequestId;
            customerMessage = stkJson.CustomerMessage || 'STK Push sent to your phone. Enter your M-Pesa PIN to confirm.';
            providerMode = 'live_daraja';
          }
        }
      }
    } catch {
      // Fall back cleanly to sandbox pending state without falsifying payment success
    }
  }

  // IMPORTANT: Never mark payment as Paid on initiation! Always Processing/Pending until callback verification.
  db.prepare(
    `UPDATE payments SET status = 'Processing', phone_number = ?, merchant_request_id = ?, checkout_request_id = ?, updated_at = ? WHERE id = ?`
  ).run(msisdn, merchantRequestId, checkoutRequestId, ts, payment.id);

  res.json({
    success: true,
    message: customerMessage,
    data: {
      paymentId: payment.id,
      orderId: order.id,
      orderNumber: order.order_number,
      status: 'Processing',
      phoneNumber: msisdn,
      merchantRequestId,
      checkoutRequestId,
      providerMode,
    },
    errors: null,
  });
});

// Safaricom Daraja Callback (authoritative verification)
cartCheckoutRouter.post('/payments/mpesa/callback', (req, res) => {
  const stkCallback = req.body?.Body?.stkCallback || req.body;
  const checkoutRequestId = stkCallback?.CheckoutRequestID;
  const resultCode = Number(stkCallback?.ResultCode);
  const resultDesc = String(stkCallback?.ResultDesc || 'Callback processed');

  if (!checkoutRequestId) {
    res.status(400).json({ success: false, message: 'Missing CheckoutRequestID', data: null, errors: null });
    return;
  }

  const payment = db.prepare(`SELECT * FROM payments WHERE checkout_request_id = ?`).get(checkoutRequestId) as any;
  if (!payment) {
    res.status(404).json({ success: false, message: 'Transaction not found', data: null, errors: null });
    return;
  }

  if (payment.status === 'Paid') {
    res.json({ success: true, message: 'Already reconciled', data: { status: 'Paid' }, errors: null });
    return;
  }

  const ts = nowIso();
  const metadataItems: any[] = stkCallback?.CallbackMetadata?.Item || [];
  const receiptItem = metadataItems.find((i) => i.Name === 'MpesaReceiptNumber');
  const receipt = receiptItem?.Value || stkCallback?.MpesaReceiptNumber || `TN${Date.now().toString().slice(-8)}`;

  if (resultCode === 0) {
    db.transaction(() => {
      db.prepare(
        `UPDATE payments SET status = 'Paid', mpesa_receipt_number = ?, provider_response = ?, paid_at = ?, updated_at = ? WHERE id = ?`
      ).run(receipt, JSON.stringify(stkCallback), ts, ts, payment.id);

      db.prepare(`UPDATE orders SET payment_status = 'Paid', order_status = 'Paid', updated_at = ? WHERE id = ?`).run(ts, payment.order_id);
      db.prepare(`INSERT INTO order_status_history (id, order_id, status, note, created_at) VALUES (?, ?, 'Paid', ?, ?)`).run(
        uid(),
        payment.order_id,
        `M-Pesa payment confirmed (Receipt: ${receipt}).`,
        ts
      );
      if (payment.user_id) {
        createNotification({
          userId: payment.user_id,
          type: 'Payment',
          title: 'M-Pesa Payment Confirmed',
          message: `Payment of KES ${Number(payment.amount).toLocaleString()} confirmed. Receipt ${receipt}.`,
          link: `/orders/${payment.order_id}`,
        });
      }
    })();

    res.json({
      success: true,
      message: 'Payment verified and confirmed.',
      data: { status: 'Paid', mpesaReceiptNumber: receipt },
      errors: null,
    });
  } else {
    const nextPayStatus = resultCode === 1032 ? 'Cancelled' : 'Failed';
    db.transaction(() => {
      db.prepare(`UPDATE payments SET status = ?, provider_response = ?, updated_at = ? WHERE id = ?`).run(
        nextPayStatus,
        JSON.stringify(stkCallback),
        ts,
        payment.id
      );
      db.prepare(`UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?`).run(nextPayStatus, ts, payment.order_id);
      db.prepare(`INSERT INTO order_status_history (id, order_id, status, note, created_at) VALUES (?, ?, 'AwaitingPayment', ?, ?)`).run(
        uid(),
        payment.order_id,
        `Payment ${nextPayStatus.toLowerCase()}: ${resultDesc}`,
        ts
      );
    })();

    res.json({
      success: false,
      message: resultDesc || 'Payment did not complete.',
      data: { status: nextPayStatus },
      errors: null,
    });
  }
});

cartCheckoutRouter.get('/payments/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
  const payment = db.prepare(`SELECT * FROM payments WHERE id = ? OR order_id = ? ORDER BY created_at DESC LIMIT 1`).get(req.params.id, req.params.id) as any;
  if (!payment) {
    res.status(404).json({ success: false, message: 'Payment not found', data: null, errors: null });
    return;
  }
  if (payment.user_id && req.user?.sub !== payment.user_id && req.user?.role !== 'Admin') {
    res.status(403).json({ success: false, message: 'Access denied', data: null, errors: null });
    return;
  }
  res.json({ success: true, message: 'Payment retrieved', data: payment, errors: null });
});
