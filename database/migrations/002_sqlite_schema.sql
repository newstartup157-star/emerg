-- Voice Kirana Local Runtime Schema (SQLite 3 / node:sqlite)
-- 1:1 table parity with 001_postgres_postgis_schema.sql

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'shopkeeper', 'admin')),
  preferred_language TEXT NOT NULL DEFAULT 'hi-en',
  otp_hash TEXT,
  otp_expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  address_line TEXT NOT NULL,
  landmark TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  opening_hours TEXT NOT NULL DEFAULT '07:00 - 22:00',
  is_open INTEGER NOT NULL DEFAULT 1,
  delivery_available INTEGER NOT NULL DEFAULT 1,
  pickup_available INTEGER NOT NULL DEFAULT 1,
  delivery_radius_km REAL NOT NULL DEFAULT 3.0,
  delivery_fee REAL NOT NULL DEFAULT 20.0,
  min_order_amount REAL NOT NULL DEFAULT 100.0,
  languages_json TEXT NOT NULL DEFAULT '["hi","en","hi-en"]',
  rating REAL NOT NULL DEFAULT 4.5,
  total_ratings INTEGER NOT NULL DEFAULT 0,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_stores_approval ON stores (approval_status);

CREATE TABLE IF NOT EXISTS products_catalog (
  id TEXT PRIMARY KEY,
  canonical_name TEXT NOT NULL UNIQUE,
  display_name_en TEXT NOT NULL,
  display_name_hi TEXT NOT NULL,
  category TEXT NOT NULL,
  default_unit TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',
  keywords_text TEXT NOT NULL DEFAULT '',
  gst_rate REAL NOT NULL DEFAULT 0.0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS store_inventory (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products_catalog(id) ON DELETE SET NULL,
  sku_name TEXT NOT NULL,
  brand TEXT,
  category TEXT NOT NULL DEFAULT 'Groceries',
  pack_size REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL,
  price REAL NOT NULL CHECK (price >= 0),
  stock_qty REAL NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  in_stock INTEGER NOT NULL DEFAULT 1,
  aliases_text TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_inventory_store ON store_inventory (store_id, in_stock);

CREATE TABLE IF NOT EXISTS shopping_lists (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'My Grocery List',
  source_transcript TEXT,
  source_language TEXT DEFAULT 'hi-en',
  budget_limit REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS list_items (
  id TEXT PRIMARY KEY,
  list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  raw_text TEXT NOT NULL,
  product_name_normalized TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'piece',
  brand_preference TEXT,
  confidence REAL NOT NULL DEFAULT 1.0,
  needs_confirmation INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quotations (
  id TEXT PRIMARY KEY,
  list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subtotal REAL NOT NULL DEFAULT 0,
  tax_amount REAL NOT NULL DEFAULT 0,
  delivery_fee REAL NOT NULL DEFAULT 0,
  estimated_total REAL NOT NULL DEFAULT 0,
  available_count INTEGER NOT NULL DEFAULT 0,
  partial_count INTEGER NOT NULL DEFAULT 0,
  unavailable_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id TEXT PRIMARY KEY,
  quotation_id TEXT NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  list_item_id TEXT REFERENCES list_items(id) ON DELETE SET NULL,
  inventory_id TEXT REFERENCES store_inventory(id) ON DELETE SET NULL,
  requested_name TEXT NOT NULL,
  requested_qty REAL NOT NULL,
  requested_unit TEXT NOT NULL,
  matched_name TEXT,
  match_status TEXT NOT NULL CHECK (match_status IN ('available', 'partial', 'unavailable')),
  match_score REAL NOT NULL DEFAULT 0,
  fulfilled_qty REAL NOT NULL DEFAULT 0,
  unit_price REAL NOT NULL DEFAULT 0,
  line_total REAL NOT NULL DEFAULT 0,
  alternatives_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES users(id),
  store_id TEXT NOT NULL REFERENCES stores(id),
  quotation_id TEXT REFERENCES quotations(id),
  list_id TEXT REFERENCES shopping_lists(id),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'packed', 'out_for_delivery', 'ready_for_pickup', 'completed', 'rejected', 'cancelled')),
  fulfillment_type TEXT NOT NULL DEFAULT 'delivery' CHECK (fulfillment_type IN ('delivery', 'pickup')),
  delivery_address TEXT,
  customer_note TEXT,
  shopkeeper_note TEXT,
  subtotal REAL NOT NULL DEFAULT 0,
  tax_amount REAL NOT NULL DEFAULT 0,
  delivery_fee REAL NOT NULL DEFAULT 0,
  final_total REAL NOT NULL DEFAULT 0,
  bill_confirmed INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'cod_pending', 'failed', 'refunded')),
  payment_method TEXT CHECK (payment_method IN ('upi', 'cod', 'pay_at_pickup')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  inventory_id TEXT REFERENCES store_inventory(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  requested_qty REAL NOT NULL,
  confirmed_qty REAL NOT NULL,
  unit TEXT NOT NULL,
  unit_price REAL NOT NULL,
  line_total REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'partial', 'unavailable', 'substituted')),
  alternative_suggestion TEXT,
  shopkeeper_note TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES users(id),
  method TEXT NOT NULL CHECK (method IN ('upi', 'cod', 'pay_at_pickup')),
  provider TEXT NOT NULL DEFAULT 'razorpay_sandbox',
  provider_order_id TEXT,
  provider_payment_id TEXT,
  upi_vpa TEXT,
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'authorized', 'captured', 'cod_scheduled', 'failed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES orders(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'push' CHECK (channel IN ('push', 'sms', 'whatsapp', 'in_app')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS demand_events (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_name_normalized TEXT NOT NULL,
  was_out_of_stock INTEGER NOT NULL DEFAULT 0,
  quantity REAL NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
