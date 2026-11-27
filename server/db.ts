import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';
import { hashPassword } from './security.ts';

const DB_PATH = path.resolve(process.cwd(), 'technara.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function uid(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      password_hash TEXT,
      role TEXT NOT NULL DEFAULT 'Customer' CHECK(role IN ('Customer', 'Admin')),
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Suspended')),
      email_verified INTEGER NOT NULL DEFAULT 0,
      email_verify_token TEXT,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      lockout_until TEXT,
      avatar_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(user_id);

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT 'Home',
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      county TEXT NOT NULL,
      town TEXT NOT NULL,
      estate TEXT,
      street TEXT NOT NULL,
      building TEXT,
      instructions TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses(user_id);

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      icon_name TEXT,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS brands (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      sku TEXT NOT NULL UNIQUE,
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      category_id TEXT NOT NULL REFERENCES categories(id),
      brand_id TEXT NOT NULL REFERENCES brands(id),
      price REAL NOT NULL,
      discount_price REAL,
      cost_price REAL NOT NULL DEFAULT 0,
      stock_quantity INTEGER NOT NULL DEFAULT 0,
      stock_threshold INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Draft', 'Archived', 'OutOfStock')),
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_new_arrival INTEGER NOT NULL DEFAULT 0,
      is_best_seller INTEGER NOT NULL DEFAULT 0,
      rating_average REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      sales_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand_id);
    CREATE INDEX IF NOT EXISTS idx_products_status ON products(status);
    CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);

    CREATE TABLE IF NOT EXISTS product_images (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      alt_text TEXT,
      is_primary INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS product_specifications (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      spec_key TEXT NOT NULL,
      spec_value TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL CHECK(movement_type IN ('Purchase', 'Sale', 'Adjustment', 'Return', 'Damaged', 'Restock')),
      quantity_change INTEGER NOT NULL,
      previous_stock INTEGER NOT NULL,
      new_stock INTEGER NOT NULL,
      reference_id TEXT,
      notes TEXT,
      created_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_inv_mov_product ON inventory_movements(product_id);

    CREATE TABLE IF NOT EXISTS carts (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      guest_id TEXT UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id TEXT PRIMARY KEY,
      cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(cart_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      description TEXT,
      discount_type TEXT NOT NULL CHECK(discount_type IN ('Percentage', 'Fixed')),
      discount_value REAL NOT NULL,
      min_purchase_amount REAL NOT NULL DEFAULT 0,
      max_discount_amount REAL,
      usage_limit INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT NOT NULL UNIQUE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      shipping_county TEXT NOT NULL,
      shipping_town TEXT NOT NULL,
      shipping_estate TEXT,
      shipping_street TEXT NOT NULL,
      shipping_building TEXT,
      shipping_instructions TEXT,
      delivery_method TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK(payment_status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Cancelled', 'Refunded')),
      order_status TEXT NOT NULL DEFAULT 'Pending' CHECK(order_status IN ('Pending', 'AwaitingPayment', 'Paid', 'Processing', 'ReadyForDispatch', 'Shipped', 'Delivered', 'Cancelled', 'Returned', 'Refunded')),
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      coupon_code TEXT,
      shipping_cost REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      internal_notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_number ON orders(order_number);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(order_status);

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      product_sku TEXT NOT NULL,
      product_image TEXT,
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      line_total REAL NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

    CREATE TABLE IF NOT EXISTS order_status_history (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT,
      changed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      method TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'KES',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Cancelled', 'Refunded')),
      phone_number TEXT,
      merchant_request_id TEXT,
      checkout_request_id TEXT,
      mpesa_receipt_number TEXT,
      provider_response TEXT,
      paid_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
    CREATE INDEX IF NOT EXISTS idx_payments_checkout_req ON payments(checkout_request_id);

    CREATE TABLE IF NOT EXISTS coupon_usages (
      id TEXT PRIMARY KEY,
      coupon_id TEXT NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      discount_applied REAL NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      title TEXT NOT NULL,
      comment TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Approved' CHECK(status IN ('Pending', 'Approved', 'Rejected')),
      is_verified_purchase INTEGER NOT NULL DEFAULT 0,
      reported_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(product_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      ticket_number TEXT NOT NULL UNIQUE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'InProgress', 'Resolved', 'Closed')),
      priority TEXT NOT NULL DEFAULT 'Normal' CHECK(priority IN ('Low', 'Normal', 'High')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
      sender_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      sender_role TEXT NOT NULL CHECK(sender_role IN ('Customer', 'Admin')),
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      user_email TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS banners (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      cta_label TEXT NOT NULL,
      cta_link TEXT NOT NULL,
      image_url TEXT NOT NULL,
      placement TEXT NOT NULL DEFAULT 'hero',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export function recordAuditLog(params: {
  userId?: string | null;
  userEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: string | null;
  ip?: string | null;
}): void {
  db.prepare(
    `INSERT INTO audit_logs (id, user_id, user_email, action, entity_type, entity_id, details, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uid(),
    params.userId ?? null,
    params.userEmail ?? null,
    params.action,
    params.entityType,
    params.entityId ?? null,
    params.details ?? null,
    params.ip ?? null,
    nowIso()
  );
}

export function createNotification(params: {
  userId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
}): void {
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(uid(), params.userId, params.type, params.title, params.message, params.link ?? null, nowIso());
}

export function recalculateProductRating(productId: string): void {
  const stats = db
    .prepare(
      `SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_rating
       FROM reviews WHERE product_id = ? AND status = 'Approved'`
    )
    .get(productId) as { cnt: number; avg_rating: number };

  db.prepare(`UPDATE products SET rating_average = ?, review_count = ?, updated_at = ? WHERE id = ?`).run(
    Math.round((stats.avg_rating || 0) * 10) / 10,
    stats.cnt || 0,
    nowIso(),
    productId
  );
}

export function seedDatabase(): void {
  const ts = nowIso();

  // Optional env-configured initial admin
  const envAdminPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  const existingAdmin = db.prepare(`SELECT id FROM users WHERE role = 'Admin' LIMIT 1`).get() as { id: string } | undefined;
  if (!existingAdmin && envAdminPass && envAdminPass.length >= 8) {
    db.prepare(
      `INSERT INTO users (id, name, email, phone, password_hash, role, status, email_verified, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'Admin', 'Active', 1, ?, ?)`
    ).run(uid(), 'Tech-Nara Operations Admin', 'admin@technara.co.ke', '+254700100000', hashPassword(envAdminPass), ts, ts);
  }

  // Seed default settings if missing
  const defaultSettings: Record<string, string> = {
    store_name: 'Tech-Nara',
    store_slogan: 'Technology Made Accessible.',
    store_email: 'support@technara.co.ke',
    store_phone: '+254 711 082 400',
    store_address: 'Tech-Nara Flagship Hub, Westlands Commercial Centre, Nairobi, Kenya',
    currency: 'KES',
    standard_shipping_fee: '350',
    free_shipping_threshold: '25000',
    express_shipping_fee: '850',
    tax_rate_percent: '0',
    cod_enabled: 'true',
    mpesa_enabled: 'true',
    card_enabled: 'true',
    bank_transfer_enabled: 'true',
  };

  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO admin_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)`
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v, ts);
  }

  const productCount = (db.prepare(`SELECT COUNT(*) as cnt FROM products`).get() as { cnt: number }).cnt;
  if (productCount > 0) return;

  // Categories (12 electronics categories)
  const categoriesData = [
    { name: 'Laptops', slug: 'laptops', desc: 'Ultrabooks, creator workstations, and business notebooks.', icon: 'Laptop', order: 1 },
    { name: 'Smartphones', slug: 'smartphones', desc: '5G flagship phones and everyday mobile hardware.', icon: 'Smartphone', order: 2 },
    { name: 'Audio', slug: 'audio', desc: 'Noise-cancelling headphones, studio monitors, and earbuds.', icon: 'Headphones', order: 3 },
    { name: 'Smart TVs', slug: 'smart-tvs', desc: '4K OLED and QLED cinema displays.', icon: 'Tv', order: 4 },
    { name: 'Accessories', slug: 'accessories', desc: 'Keyboards, precision mice, GaN chargers, and docks.', icon: 'Keyboard', order: 5 },
    { name: 'Computers', slug: 'computers', desc: 'Desktop towers, mini PCs, and all-in-one systems.', icon: 'Monitor', order: 6 },
    { name: 'Tablets', slug: 'tablets', desc: 'Pro drawing slates and portable productivity tablets.', icon: 'Tablet', order: 7 },
    { name: 'Gaming', slug: 'gaming', desc: 'Consoles, high-refresh monitors, and pro controllers.', icon: 'Gamepad2', order: 8 },
    { name: 'Networking', slug: 'networking', desc: 'Wi-Fi 7 mesh routers, switches, and fiber modems.', icon: 'Wifi', order: 9 },
    { name: 'Smart Home', slug: 'smart-home', desc: 'Wearables, smart watches, and home automation hubs.', icon: 'Watch', order: 10 },
    { name: 'Printers', slug: 'printers', desc: 'Wireless EcoTank and laser office printers.', icon: 'Printer', order: 11 },
    { name: 'Storage Devices', slug: 'storage-devices', desc: 'Portable NVMe SSDs, NAS drives, and memory cards.', icon: 'HardDrive', order: 12 },
  ];

  const catMap = new Map<string, string>();
  const insCat = db.prepare(
    `INSERT INTO categories (id, name, slug, description, icon_name, display_order, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  for (const c of categoriesData) {
    const id = uid();
    catMap.set(c.slug, id);
    insCat.run(id, c.name, c.slug, c.desc, c.icon, c.order, ts, ts);
  }

  // Brands
  const brandsData = [
    { name: 'Apple', slug: 'apple', desc: 'Precision silicon notebooks, iPhone, and wearables.' },
    { name: 'Samsung', slug: 'samsung', desc: 'Galaxy mobile devices and OLED displays.' },
    { name: 'Sony', slug: 'sony', desc: 'Reference acoustic headphones and Bravia displays.' },
    { name: 'Dell', slug: 'dell', desc: 'XPS ultrabooks and enterprise monitors.' },
    { name: 'Lenovo', slug: 'lenovo', desc: 'ThinkPad reliability and Legion performance.' },
    { name: 'LG', slug: 'lg', desc: 'Self-lit OLED TVs and UltraFine displays.' },
    { name: 'Keychron', slug: 'keychron', desc: 'CNC aluminum wireless mechanical keyboards.' },
    { name: 'Logitech', slug: 'logitech', desc: 'Master series mice and studio peripherals.' },
    { name: 'TP-Link', slug: 'tp-link', desc: 'Wi-Fi 7 mesh systems and gigabit networking.' },
    { name: 'SanDisk', slug: 'sandisk', desc: 'High-speed portable NVMe storage.' },
    { name: 'Anker', slug: 'anker', desc: 'GaN Prime charging and power architecture.' },
    { name: 'HP', slug: 'hp', desc: 'Smart Tank office printers and business hardware.' },
  ];

  const brandMap = new Map<string, string>();
  const insBrand = db.prepare(
    `INSERT INTO brands (id, name, slug, description, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)`
  );
  for (const b of brandsData) {
    const id = uid();
    brandMap.set(b.slug, id);
    insBrand.run(id, b.name, b.slug, b.desc, ts, ts);
  }

  const IMG = {
    hero: '/src/assets/images/hero_technara_flagship_1795801307892.jpg',
    laptop: '/src/assets/images/prod_laptop_pro_1795801308645.jpg',
    phone: '/src/assets/images/prod_smartphone_5g_1795801308742.jpg',
    headphones: '/src/assets/images/prod_headphones_anc_1795801308569.jpg',
    watch: '/src/assets/images/prod_smartwatch_ultra_1795801309027.jpg',
    keyboard: '/src/assets/images/prod_keyboard_mech_1795801308059.jpg',
    tv: '/src/assets/images/prod_smart_tv_oled_1795801307939.jpg',
    router: '/src/assets/images/prod_router_mesh_1795801308424.jpg',
  };

  // Banners
  db.prepare(
    `INSERT INTO banners (id, title, subtitle, cta_label, cta_link, image_url, placement, is_active, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'hero', 1, 1, ?)`
  ).run(
    uid(),
    'Discover Your Next Technology.',
    'Shop verified laptops, 5G smartphones, studio audio, and smart workspace hardware with fast delivery across Kenya.',
    'Shop Catalog',
    '/products',
    IMG.hero,
    ts
  );

  // 16 Rich Products
  const productsSeed = [
    {
      name: 'NaraBook Pro 14 M3 Workstation',
      slug: 'narabook-pro-14-m3-workstation',
      sku: 'TN-LPT-1401',
      short: '14.2-inch Liquid XDR display, 16GB unified memory, 512GB NVMe SSD.',
      desc: 'Engineered in a precision-milled space-gray aluminum chassis for software engineers, architects, and media creators. Delivers up to 18 hours of silent battery endurance and studio-grade thermal efficiency.',
      cat: 'laptops',
      brand: 'apple',
      price: 215000,
      discount: 198500,
      cost: 168000,
      stock: 14,
      threshold: 4,
      featured: 1,
      newArrival: 1,
      bestSeller: 1,
      sales: 38,
      images: [IMG.laptop, IMG.hero],
      specs: [
        ['Processor', '10-Core Apple M3 Silicon'],
        ['Memory', '16GB Unified LPDDR5'],
        ['Storage', '512GB PCIe Gen4 NVMe SSD'],
        ['Display', '14.2" 3024x1964 120Hz ProMotion'],
        ['Ports', '3x Thunderbolt 4, HDMI 2.1, SDXC'],
        ['Warranty', '1 Year Official Tech-Nara Care'],
      ],
    },
    {
      name: 'Dell XPS 15 OLED Creator Edition',
      slug: 'dell-xps-15-oled-creator-edition',
      sku: 'TN-LPT-1502',
      short: 'Intel Core Ultra 7, 32GB DDR5, 1TB SSD, 3.5K Touch OLED.',
      desc: 'Precision CNC-machined aluminum frame with edge-to-edge 3.5K OLED touch display calibrated to 100% DCI-P3 color accuracy.',
      cat: 'laptops',
      brand: 'dell',
      price: 248000,
      discount: 232000,
      cost: 195000,
      stock: 9,
      threshold: 3,
      featured: 1,
      newArrival: 0,
      bestSeller: 1,
      sales: 26,
      images: [IMG.laptop],
      specs: [
        ['Processor', 'Intel Core Ultra 7 155H'],
        ['RAM', '32GB DDR5 5600MHz'],
        ['Storage', '1TB M.2 PCIe NVMe SSD'],
        ['Display', '15.6" 3.5K (3456x2160) OLED Touch'],
        ['Operating System', 'Windows 11 Pro'],
      ],
    },
    {
      name: 'ThinkPad X1 Carbon Gen 12 Business',
      slug: 'thinkpad-x1-carbon-gen-12',
      sku: 'TN-LPT-1203',
      short: 'Ultralight 1.09kg carbon-weave chassis, Core i7, 16GB RAM, 512GB SSD.',
      desc: 'Built for enterprise mobility with MIL-STD-810H durability, hardware TPM 2.0 security, and tactile backlit keyboard.',
      cat: 'laptops',
      brand: 'lenovo',
      price: 189000,
      discount: null,
      cost: 149000,
      stock: 4,
      threshold: 5,
      featured: 0,
      newArrival: 1,
      bestSeller: 0,
      sales: 15,
      images: [IMG.laptop],
      specs: [
        ['Processor', 'Intel Core Ultra 7 vPro'],
        ['RAM', '16GB LPDDR5x'],
        ['Storage', '512GB Gen4 SSD'],
        ['Weight', '1.09 kg'],
        ['Security', 'dTPM 2.0 + Fingerprint + IR Camera'],
      ],
    },
    {
      name: 'Titanium Pro 16 Max 5G (256GB)',
      slug: 'titanium-pro-16-max-5g-256gb',
      sku: 'TN-PHN-1601',
      short: 'Grade-5 titanium frame, 6.9" LTPO OLED 120Hz, 48MP periscope zoom.',
      desc: 'Flagship mobile photography and desktop-class mobile computing in a brushed natural titanium enclosure with dual-eSIM 5G support across Kenyan networks.',
      cat: 'smartphones',
      brand: 'apple',
      price: 178000,
      discount: 169000,
      cost: 142000,
      stock: 22,
      threshold: 6,
      featured: 1,
      newArrival: 1,
      bestSeller: 1,
      sales: 64,
      images: [IMG.phone, IMG.hero],
      specs: [
        ['Display', '6.9" Super Retina XDR 120Hz'],
        ['Storage', '256GB NVMe'],
        ['Camera', '48MP Main + 48MP Ultrawide + 5x Telephoto'],
        ['Connectivity', '5G Sub-6, Wi-Fi 7, USB-C 10Gbps'],
        ['Battery', '4685 mAh, 25W MagSafe'],
      ],
    },
    {
      name: 'Galaxy S25 Ultra 5G Enterprise (512GB)',
      slug: 'galaxy-s25-ultra-5g-512gb',
      sku: 'TN-PHN-2502',
      short: 'Integrated S-Pen, 200MP quad array, Snapdragon Elite silicon.',
      desc: 'Engineered for power users with anti-reflective Gorilla Armor glass, integrated S-Pen stylus, and all-day 5000mAh fast-charge endurance.',
      cat: 'smartphones',
      brand: 'samsung',
      price: 165000,
      discount: 154500,
      cost: 129000,
      stock: 17,
      threshold: 5,
      featured: 1,
      newArrival: 1,
      bestSeller: 1,
      sales: 51,
      images: [IMG.phone],
      specs: [
        ['Display', '6.8" Dynamic AMOLED 2X QHD+'],
        ['RAM / Storage', '12GB / 512GB'],
        ['Camera', '200MP Wide + 50MP Periscope'],
        ['Stylus', 'Integrated Low-Latency S-Pen'],
        ['Resistance', 'IP68 Water & Dust'],
      ],
    },
    {
      name: 'Sony WH-1000XM5 Reference ANC Headphones',
      slug: 'sony-wh-1000xm5-anc-headphones',
      sku: 'TN-AUD-5001',
      short: 'Dual-processor adaptive noise cancellation, 30-hour battery, multipoint.',
      desc: 'Studio-calibrated 30mm carbon-fiber drivers paired with eight microphones for industry-leading acoustic isolation during flights and deep focus work.',
      cat: 'audio',
      brand: 'sony',
      price: 46500,
      discount: 41900,
      cost: 33000,
      stock: 28,
      threshold: 6,
      featured: 1,
      newArrival: 0,
      bestSeller: 1,
      sales: 89,
      images: [IMG.headphones, IMG.hero],
      specs: [
        ['Driver Unit', '30mm Carbon Fiber Composite'],
        ['Battery Life', '30 Hours (ANC On) / USB-C PD Fast Charge'],
        ['Codecs', 'LDAC, AAC, SBC'],
        ['Bluetooth', 'Bluetooth 5.3 Multipoint'],
        ['Weight', '250g'],
      ],
    },
    {
      name: 'LG C4 65-Inch 4K Evo OLED Smart TV',
      slug: 'lg-c4-65-4k-evo-oled-tv',
      sku: 'TN-TVS-6501',
      short: 'Self-lit 4K OLED pixels, 144Hz VRR gaming, Dolby Vision & Atmos.',
      desc: 'Infinite contrast ratio with perfect blacks, ultra-slim gallery bezel, four HDMI 2.1 ports, and alpha-9 AI processor for cinema and console gaming.',
      cat: 'smart-tvs',
      brand: 'lg',
      price: 239000,
      discount: 219000,
      cost: 178000,
      stock: 6,
      threshold: 3,
      featured: 1,
      newArrival: 1,
      bestSeller: 0,
      sales: 19,
      images: [IMG.tv],
      specs: [
        ['Panel', '65" 4K Self-Lit Evo OLED'],
        ['Refresh Rate', '120Hz Native (144Hz VRR)'],
        ['HDR', 'Dolby Vision IQ, HDR10, HLG'],
        ['Audio', '40W 2.2Ch Dolby Atmos'],
        ['Ports', '4x HDMI 2.1, 3x USB, Optical, eARC'],
      ],
    },
    {
      name: 'Keychron Q1 Pro CNC Mechanical Keyboard + MX Combo',
      slug: 'keychron-q1-pro-cnc-mechanical-keyboard',
      sku: 'TN-ACC-1101',
      short: 'Full CNC aluminum 75% QMK/VIA wireless keyboard with cobalt keycaps.',
      desc: 'Double-gasket mount architecture with hot-swappable tactile switches, PBT double-shot keycaps, and multi-host Bluetooth 5.1 / USB-C wired connectivity.',
      cat: 'accessories',
      brand: 'keychron',
      price: 26500,
      discount: 23900,
      cost: 17500,
      stock: 31,
      threshold: 8,
      featured: 1,
      newArrival: 1,
      bestSeller: 1,
      sales: 74,
      images: [IMG.keyboard],
      specs: [
        ['Layout', '75% Compact with Rotary Encoder'],
        ['Frame', '6063 CNC Anodized Aluminum'],
        ['Firmware', 'QMK / VIA Open Programmable'],
        ['Battery', '4000mAh Rechargeable Li-Po'],
        ['Compatibility', 'macOS, Windows, Linux'],
      ],
    },
    {
      name: 'Logitech MX Master 3S Precision Mouse',
      slug: 'logitech-mx-master-3s-mouse',
      sku: 'TN-ACC-3002',
      short: '8000 DPI Darkfield glass sensor, MagSpeed electromagnetic wheel.',
      desc: 'Sculpted ergonomic contour with quiet tactile switches and seamless multi-computer Flow control across Windows and macOS.',
      cat: 'accessories',
      brand: 'logitech',
      price: 15800,
      discount: 14200,
      cost: 10500,
      stock: 42,
      threshold: 10,
      featured: 0,
      newArrival: 0,
      bestSeller: 1,
      sales: 112,
      images: [IMG.keyboard],
      specs: [
        ['Sensor', '8000 DPI Darkfield (tracks on glass)'],
        ['Scroll', 'MagSpeed Electromagnetic 1000 lines/sec'],
        ['Connectivity', 'Logi Bolt USB-C + 3-Channel Bluetooth'],
        ['Battery', 'Up to 70 Days per USB-C Charge'],
      ],
    },
    {
      name: 'NaraWatch Ultra Titanium GPS + Cellular',
      slug: 'narawatch-ultra-titanium',
      sku: 'TN-SHM-4001',
      short: '49mm aerospace titanium case, dual-frequency GPS, sapphire crystal.',
      desc: 'Designed for endurance athletes and executives with a 3000-nit sapphire display, 72-hour battery mode, ECG heart telemetry, and midnight woven loop.',
      cat: 'smart-home',
      brand: 'apple',
      price: 112000,
      discount: 104500,
      cost: 84000,
      stock: 11,
      threshold: 4,
      featured: 1,
      newArrival: 1,
      bestSeller: 0,
      sales: 29,
      images: [IMG.watch],
      specs: [
        ['Case', '49mm Aerospace-Grade Titanium'],
        ['Glass', 'Flat Sapphire Crystal'],
        ['Water Rating', '100m / EN13319 Dive Certified'],
        ['Navigation', 'Precision Dual-Frequency L1 + L5 GPS'],
      ],
    },
    {
      name: 'TP-Link Deco BE65 Wi-Fi 7 Tri-Band Mesh System',
      slug: 'tp-link-deco-be65-wifi-7-mesh',
      sku: 'TN-NET-7001',
      short: '11 Gbps BE11000 tri-band Wi-Fi 7 with four 2.5Gbps Ethernet ports.',
      desc: 'Future-proof fiber broadband mesh tower featuring 320MHz 6GHz channels, Multi-Link Operation (MLO), and whole-office coverage.',
      cat: 'networking',
      brand: 'tp-link',
      price: 38500,
      discount: 34900,
      cost: 26500,
      stock: 16,
      threshold: 5,
      featured: 0,
      newArrival: 1,
      bestSeller: 0,
      sales: 23,
      images: [IMG.router],
      specs: [
        ['Standard', 'IEEE 802.11be (Wi-Fi 7)'],
        ['Speed', 'BE11000 (5760 + 4320 + 574 Mbps)'],
        ['Ports', '4x 2.5Gbps WAN/LAN + USB 3.0'],
        ['Coverage', 'Up to 3,200 sq ft per node'],
      ],
    },
    {
      name: 'SanDisk Extreme Pro 2TB Portable NVMe SSD',
      slug: 'sandisk-extreme-pro-2tb-nvme-ssd',
      sku: 'TN-STR-2001',
      short: '2000MB/s USB 3.2 Gen 2x2 forged aluminum chassis, IP65 rugged.',
      desc: 'Pocket-sized forged aluminum NVMe drive built for 4K/8K ProRes video workflows with 256-bit AES hardware encryption.',
      cat: 'storage-devices',
      brand: 'sandisk',
      price: 32500,
      discount: 29800,
      cost: 22800,
      stock: 25,
      threshold: 6,
      featured: 0,
      newArrival: 0,
      bestSeller: 1,
      sales: 47,
      images: [IMG.router],
      specs: [
        ['Capacity', '2TB NVMe Solid State'],
        ['Read/Write Speed', 'Up to 2000 MB/s'],
        ['Interface', 'USB-C 3.2 Gen 2x2 (20Gbps)'],
        ['Protection', 'IP65 Water/Dust & 3m Drop'],
      ],
    },
    {
      name: 'Anker Prime 100W GaN II 3-Port Fast Charger',
      slug: 'anker-prime-100w-gan-charger',
      sku: 'TN-ACC-1003',
      short: 'Dual USB-C PD 3.0 + USB-A with ActiveShield 2.0 thermal guard.',
      desc: 'Powers a 16-inch workstation laptop, smartphone, and wireless earbuds simultaneously from a compact wall adapter.',
      cat: 'accessories',
      brand: 'anker',
      price: 9800,
      discount: 8500,
      cost: 5900,
      stock: 54,
      threshold: 12,
      featured: 0,
      newArrival: 0,
      bestSeller: 1,
      sales: 138,
      images: [IMG.router],
      specs: [
        ['Total Output', '100W Max GaN Architecture'],
        ['Ports', '2x USB-C PD + 1x USB-A'],
        ['Safety', 'ActiveShield 2.0 Real-Time Thermal Monitoring'],
        ['Cable', 'Includes 1.5m 100W Braided USB-C Cable'],
      ],
    },
    {
      name: 'Dell UltraSharp 27 4K USB-C Hub Monitor',
      slug: 'dell-ultrasharp-27-4k-hub-monitor',
      sku: 'TN-CMP-2701',
      short: 'IPS Black 2000:1 panel, 90W USB-C single-cable power & RJ45.',
      desc: 'Built for clean single-cable desk setups with built-in gigabit Ethernet, KVM switch, and factory-calibrated Delta E < 2 color precision.',
      cat: 'computers',
      brand: 'dell',
      price: 78500,
      discount: 72900,
      cost: 57000,
      stock: 8,
      threshold: 3,
      featured: 0,
      newArrival: 1,
      bestSeller: 0,
      sales: 17,
      images: [IMG.tv],
      specs: [
        ['Resolution', '3840 x 2160 4K UHD IPS Black'],
        ['Color Gamut', '98% DCI-P3, 100% sRGB'],
        ['Power Delivery', '90W USB-C Upstream'],
        ['Hub Ports', 'RJ45, 4x USB-A, 2x USB-C, HDMI, DP'],
      ],
    },
    {
      name: 'Galaxy Tab S10 Pro 12.4 OLED (256GB)',
      slug: 'galaxy-tab-s10-pro-12-4-oled',
      sku: 'TN-TAB-1001',
      short: '12.4" 120Hz AMOLED, included S-Pen, DeX desktop mode.',
      desc: 'Ultra-thin aluminum slate for digital illustration, document annotation, and portable dual-screen workstation productivity.',
      cat: 'tablets',
      brand: 'samsung',
      price: 118000,
      discount: 109000,
      cost: 88000,
      stock: 3,
      threshold: 4,
      featured: 0,
      newArrival: 1,
      bestSeller: 0,
      sales: 12,
      images: [IMG.phone],
      specs: [
        ['Display', '12.4" Dynamic AMOLED 2X 120Hz'],
        ['Storage', '256GB + microSD up to 1.5TB'],
        ['Audio', 'Quad AKG Speakers with Dolby Atmos'],
        ['Battery', '10,090 mAh 45W Fast Charging'],
      ],
    },
    {
      name: 'HP Smart Tank 750 Wireless Duplex Printer',
      slug: 'hp-smart-tank-750-wireless-printer',
      sku: 'TN-PRT-7501',
      short: 'Auto two-sided printing, dual-band Wi-Fi, 18,000 black pages ink.',
      desc: 'High-efficiency cartridge-free office printer with automatic document feeder, mobile print app, and ultra-low cost per page.',
      cat: 'printers',
      brand: 'hp',
      price: 42000,
      discount: null,
      cost: 31500,
      stock: 7,
      threshold: 3,
      featured: 0,
      newArrival: 0,
      bestSeller: 0,
      sales: 14,
      images: [IMG.router],
      specs: [
        ['Functions', 'Print, Scan, Copy, ADF, Auto-Duplex'],
        ['Connectivity', 'Dual-Band Wi-Fi, Ethernet, USB'],
        ['Included Ink', 'Up to 18,000 Black / 8,000 Color Pages'],
      ],
    },
  ];

  const insProd = db.prepare(
    `INSERT INTO products (
      id, name, slug, sku, short_description, description, category_id, brand_id,
      price, discount_price, cost_price, stock_quantity, stock_threshold, status,
      is_featured, is_new_arrival, is_best_seller, rating_average, review_count, sales_count,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insImg = db.prepare(
    `INSERT INTO product_images (id, product_id, url, alt_text, is_primary, sort_order) VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insSpec = db.prepare(
    `INSERT INTO product_specifications (id, product_id, spec_key, spec_value, sort_order) VALUES (?, ?, ?, ?, ?)`
  );
  const insMov = db.prepare(
    `INSERT INTO inventory_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, notes, created_at)
     VALUES (?, ?, 'Purchase', ?, 0, ?, 'Initial opening stock', ?)`
  );

  const prodIds: { id: string; name: string; sku: string; price: number; image: string }[] = [];

  for (const p of productsSeed) {
    const pid = uid();
    const catId = catMap.get(p.cat)!;
    const brandId = brandMap.get(p.brand)!;
    insProd.run(
      pid,
      p.name,
      p.slug,
      p.sku,
      p.short,
      p.desc,
      catId,
      brandId,
      p.price,
      p.discount,
      p.cost,
      p.stock,
      p.threshold,
      p.featured,
      p.newArrival,
      p.bestSeller,
      4.7,
      0,
      p.sales,
      ts,
      ts
    );
    p.images.forEach((url, idx) => {
      insImg.run(uid(), pid, url, p.name, idx === 0 ? 1 : 0, idx);
    });
    p.specs.forEach(([k, v], idx) => {
      insSpec.run(uid(), pid, k, v, idx);
    });
    insMov.run(uid(), pid, p.stock, p.stock, ts);
    prodIds.push({ id: pid, name: p.name, sku: p.sku, price: p.discount ?? p.price, image: p.images[0] });
  }

  // Coupons
  const futureDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
  const insCoupon = db.prepare(
    `INSERT INTO coupons (id, code, description, discount_type, discount_value, min_purchase_amount, max_discount_amount, usage_limit, used_count, expires_at, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  insCoupon.run(uid(), 'NARA10', '10% off orders above KES 20,000 (capped at KES 15,000)', 'Percentage', 10, 20000, 15000, 500, 12, futureDate, ts, ts);
  insCoupon.run(uid(), 'TECH2500', 'KES 2,500 instant savings on orders above KES 30,000', 'Fixed', 2500, 30000, null, 200, 5, futureDate, ts, ts);

  // Sample historical customers (no hardcoded login passwords; password_hash null until they set via reset/register)
  const sampleCustomers = [
    { name: 'Amara Ochieng', email: 'amara.ochieng@technara-demo.co.ke', phone: '+254712345678', county: 'Nairobi', town: 'Westlands', street: 'Mpaka Road' },
    { name: 'David Kamau', email: 'david.kamau@technara-demo.co.ke', phone: '+254722987654', county: 'Kiambu', town: 'Ruaka', street: 'Limuru Road' },
    { name: 'Fatuma Hassan', email: 'fatuma.hassan@technara-demo.co.ke', phone: '+254733456789', county: 'Mombasa', town: 'Nyali', street: 'Links Road' },
  ];

  const customerIds: string[] = [];
  const insUser = db.prepare(
    `INSERT INTO users (id, name, email, phone, password_hash, role, status, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, ?, NULL, 'Customer', 'Active', 1, ?, ?)`
  );
  const insAddr = db.prepare(
    `INSERT INTO addresses (id, user_id, label, full_name, phone, county, town, estate, street, is_default, created_at, updated_at)
     VALUES (?, ?, 'Home', ?, ?, ?, ?, 'Central', ?, 1, ?, ?)`
  );

  for (const c of sampleCustomers) {
    const cid = uid();
    customerIds.push(cid);
    const createdAt = new Date(Date.now() - 25 * 86400000).toISOString();
    insUser.run(cid, c.name, c.email, c.phone, createdAt, createdAt);
    insAddr.run(uid(), cid, c.name, c.phone, c.county, c.town, c.street, createdAt, createdAt);
  }

  // Sample historical orders across past 21 days for real analytics
  const sampleOrdersSpec = [
    { daysAgo: 18, custIdx: 0, itemIdx: 0, qty: 1, status: 'Delivered', payStatus: 'Paid', method: 'M-Pesa' },
    { daysAgo: 14, custIdx: 1, itemIdx: 5, qty: 2, status: 'Delivered', payStatus: 'Paid', method: 'M-Pesa' },
    { daysAgo: 11, custIdx: 2, itemIdx: 3, qty: 1, status: 'Delivered', payStatus: 'Paid', method: 'Card' },
    { daysAgo: 7, custIdx: 0, itemIdx: 7, qty: 1, status: 'Shipped', payStatus: 'Paid', method: 'M-Pesa' },
    { daysAgo: 4, custIdx: 1, itemIdx: 4, qty: 1, status: 'Processing', payStatus: 'Paid', method: 'M-Pesa' },
    { daysAgo: 2, custIdx: 2, itemIdx: 10, qty: 1, status: 'AwaitingPayment', payStatus: 'Pending', method: 'M-Pesa' },
    { daysAgo: 0, custIdx: 0, itemIdx: 12, qty: 2, status: 'Paid', payStatus: 'Paid', method: 'M-Pesa' },
  ];

  const insOrder = db.prepare(
    `INSERT INTO orders (
      id, order_number, user_id, customer_name, customer_email, customer_phone,
      shipping_county, shipping_town, shipping_estate, shipping_street,
      delivery_method, payment_method, payment_status, order_status,
      subtotal, discount_amount, shipping_cost, tax_amount, total_amount, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Central', ?, 'Standard', ?, ?, ?, ?, 0, ?, 0, ?, ?, ?)`
  );
  const insOrderItem = db.prepare(
    `INSERT INTO order_items (id, order_id, product_id, product_name, product_sku, product_image, unit_price, quantity, line_total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insHist = db.prepare(
    `INSERT INTO order_status_history (id, order_id, status, note, created_at) VALUES (?, ?, ?, ?, ?)`
  );
  const insPay = db.prepare(
    `INSERT INTO payments (id, order_id, user_id, method, amount, currency, status, phone_number, mpesa_receipt_number, paid_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'KES', ?, ?, ?, ?, ?, ?)`
  );

  sampleOrdersSpec.forEach((o, idx) => {
    const cust = sampleCustomers[o.custIdx];
    const custId = customerIds[o.custIdx];
    const prod = prodIds[o.itemIdx];
    const oid = uid();
    const orderNumber = `TN-2026-${String(1041 + idx)}`;
    const oDate = new Date(Date.now() - o.daysAgo * 86400000).toISOString();
    const subtotal = prod.price * o.qty;
    const shipping = subtotal >= 25000 ? 0 : 350;
    const total = subtotal + shipping;

    insOrder.run(
      oid,
      orderNumber,
      custId,
      cust.name,
      cust.email,
      cust.phone,
      cust.county,
      cust.town,
      cust.street,
      o.method,
      o.payStatus,
      o.status,
      subtotal,
      shipping,
      total,
      oDate,
      oDate
    );
    insOrderItem.run(uid(), oid, prod.id, prod.name, prod.sku, prod.image, prod.price, o.qty, subtotal);
    insHist.run(uid(), oid, o.status, `Order status updated to ${o.status}`, oDate);
    insPay.run(
      uid(),
      oid,
      custId,
      o.method,
      total,
      o.payStatus,
      cust.phone,
      o.payStatus === 'Paid' ? `SK${89012 + idx}TN` : null,
      o.payStatus === 'Paid' ? oDate : null,
      oDate,
      oDate
    );
  });

  // Sample approved reviews
  const insRev = db.prepare(
    `INSERT INTO reviews (id, product_id, user_id, rating, title, comment, status, is_verified_purchase, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'Approved', 1, ?, ?)`
  );
  insRev.run(
    uid(),
    prodIds[0].id,
    customerIds[0],
    5,
    'Quiet power for daily engineering work',
    'Battery lasts through a full workday in Nairobi without carrying a charger, and the 120Hz screen is razor sharp.',
    ts,
    ts
  );
  insRev.run(
    uid(),
    prodIds[5].id,
    customerIds[1],
    5,
    'Reference-level noise isolation',
    'Blocks out traffic and office chatter effortlessly. M-Pesa checkout and Westlands delivery took under 3 hours.',
    ts,
    ts
  );
  insRev.run(
    uid(),
    prodIds[3].id,
    customerIds[2],
    5,
    'Outstanding camera and titanium build',
    'Genuine sealed unit with local warranty verification. Fast delivery to Nyali.',
    ts,
    ts
  );

  recalculateProductRating(prodIds[0].id);
  recalculateProductRating(prodIds[5].id);
  recalculateProductRating(prodIds[3].id);
}
