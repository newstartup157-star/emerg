-- Voice Kirana Griha Udyog & Homemade Papad Feature Migration (SQLite 3)
PRAGMA foreign_keys = ON;

-- 1. Women Homemaker / Griha Udyog Producers
CREATE TABLE IF NOT EXISTS griha_udyog_makers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  locality TEXT NOT NULL DEFAULT 'Lajpat Nagar',
  story TEXT NOT NULL,
  years_active INTEGER NOT NULL DEFAULT 5,
  avatar_emoji TEXT NOT NULL DEFAULT '👵',
  rating REAL NOT NULL DEFAULT 4.9,
  total_orders INTEGER NOT NULL DEFAULT 0,
  total_earnings REAL NOT NULL DEFAULT 0.0,
  verified INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_griha_makers_phone ON griha_udyog_makers (phone);

-- 2. Papad & Traditional Food Listings
CREATE TABLE IF NOT EXISTS papad_listings (
  id TEXT PRIMARY KEY,
  maker_id TEXT NOT NULL REFERENCES griha_udyog_makers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  variety TEXT NOT NULL, -- 'moong', 'urad_kali_mirch', 'chana_masala', 'rice_khichiya', 'garlic_masala', 'methi'
  description TEXT NOT NULL,
  ingredients TEXT NOT NULL,
  pack_weight_g INTEGER NOT NULL DEFAULT 200,
  retail_price REAL NOT NULL, -- Price for retail buyers per packet
  wholesale_price REAL NOT NULL, -- Wholesale price per packet for Kirana shopkeepers
  min_wholesale_qty INTEGER NOT NULL DEFAULT 20, -- Minimum packet count for shopkeeper wholesale
  stock_qty INTEGER NOT NULL DEFAULT 100,
  is_available INTEGER NOT NULL DEFAULT 1,
  badge TEXT NOT NULL DEFAULT '100% Homemade · Sun-Dried',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_papad_maker ON papad_listings (maker_id);

-- 3. Orders placed directly to Homemakers (from Buyers or Shopkeepers)
CREATE TABLE IF NOT EXISTS papad_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  order_type TEXT NOT NULL CHECK (order_type IN ('buyer_retail', 'shopkeeper_wholesale')),
  maker_id TEXT NOT NULL REFERENCES griha_udyog_makers(id) ON DELETE CASCADE,
  listing_id TEXT NOT NULL REFERENCES papad_listings(id) ON DELETE CASCADE,
  buyer_id TEXT REFERENCES users(id),
  store_id TEXT REFERENCES stores(id),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price REAL NOT NULL,
  total_amount REAL NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cod' CHECK (payment_method IN ('cod', 'upi', 'credit_khata')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid')),
  order_status TEXT NOT NULL DEFAULT 'received' CHECK (order_status IN ('received', 'preparing', 'dispatched', 'delivered', 'cancelled')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_papad_orders_maker ON papad_orders (maker_id, created_at);
CREATE INDEX IF NOT EXISTS idx_papad_orders_buyer ON papad_orders (buyer_id);
CREATE INDEX IF NOT EXISTS idx_papad_orders_store ON papad_orders (store_id);
