-- Voice Kirana Production Schema (PostgreSQL 15+ with PostGIS)
-- Run: psql "$DATABASE_URL" -f database/migrations/001_postgres_postgis_schema.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'shopkeeper', 'admin')),
  preferred_language VARCHAR(10) NOT NULL DEFAULT 'hi-en',
  otp_hash VARCHAR(255),
  otp_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label VARCHAR(50) NOT NULL DEFAULT 'Home',
  address_line TEXT NOT NULL,
  landmark VARCHAR(150),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography) STORED,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  address TEXT NOT NULL,
  phone VARCHAR(20) NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  location GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography) STORED,
  opening_hours VARCHAR(80) NOT NULL DEFAULT '07:00 - 22:00',
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_available BOOLEAN NOT NULL DEFAULT TRUE,
  pickup_available BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_radius_km DOUBLE PRECISION NOT NULL DEFAULT 3.0,
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 20.00,
  min_order_amount NUMERIC(10, 2) NOT NULL DEFAULT 100.00,
  languages_json JSONB NOT NULL DEFAULT '["hi","en","hi-en"]'::jsonb,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.50,
  total_ratings INT NOT NULL DEFAULT 0,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stores_location ON stores USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_stores_approval ON stores (approval_status);

CREATE TABLE IF NOT EXISTS products_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_name VARCHAR(160) NOT NULL UNIQUE,
  display_name_en VARCHAR(160) NOT NULL,
  display_name_hi VARCHAR(160) NOT NULL,
  category VARCHAR(80) NOT NULL,
  default_unit VARCHAR(30) NOT NULL,
  aliases_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  keywords_text TEXT NOT NULL DEFAULT '',
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_catalog_trgm ON products_catalog USING GIN (canonical_name gin_trgm_ops);

CREATE TABLE IF NOT EXISTS store_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products_catalog(id) ON DELETE SET NULL,
  sku_name VARCHAR(180) NOT NULL,
  brand VARCHAR(100),
  category VARCHAR(80) NOT NULL DEFAULT 'Groceries',
  pack_size DOUBLE PRECISION NOT NULL DEFAULT 1,
  unit VARCHAR(30) NOT NULL,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  stock_qty DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  aliases_text TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_store ON store_inventory (store_id, in_stock);

CREATE TABLE IF NOT EXISTS shopping_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL DEFAULT 'My Grocery List',
  source_transcript TEXT,
  source_language VARCHAR(20) DEFAULT 'hi-en',
  budget_limit NUMERIC(10, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS list_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id UUID NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  raw_text TEXT NOT NULL,
  product_name_normalized VARCHAR(160) NOT NULL,
  quantity DOUBLE PRECISION NOT NULL DEFAULT 1,
  unit VARCHAR(30) NOT NULL DEFAULT 'piece',
  brand_preference VARCHAR(100),
  confidence NUMERIC(4, 3) NOT NULL DEFAULT 1.000,
  needs_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id UUID NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  estimated_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  available_count INT NOT NULL DEFAULT 0,
  partial_count INT NOT NULL DEFAULT 0,
  unavailable_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  list_item_id UUID REFERENCES list_items(id) ON DELETE SET NULL,
  inventory_id UUID REFERENCES store_inventory(id) ON DELETE SET NULL,
  requested_name VARCHAR(160) NOT NULL,
  requested_qty DOUBLE PRECISION NOT NULL,
  requested_unit VARCHAR(30) NOT NULL,
  matched_name VARCHAR(180),
  match_status VARCHAR(20) NOT NULL CHECK (match_status IN ('available', 'partial', 'unavailable')),
  match_score NUMERIC(4, 3) NOT NULL DEFAULT 0,
  fulfilled_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
  unit_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  alternatives_json JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number VARCHAR(30) NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES users(id),
  store_id UUID NOT NULL REFERENCES stores(id),
  quotation_id UUID REFERENCES quotations(id),
  list_id UUID REFERENCES shopping_lists(id),
  status VARCHAR(30) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'packed', 'out_for_delivery', 'ready_for_pickup', 'completed', 'rejected', 'cancelled')),
  fulfillment_type VARCHAR(20) NOT NULL DEFAULT 'delivery' CHECK (fulfillment_type IN ('delivery', 'pickup')),
  delivery_address TEXT,
  customer_note TEXT,
  shopkeeper_note TEXT,
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  final_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  bill_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  payment_status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'cod_pending', 'failed', 'refunded')),
  payment_method VARCHAR(20) CHECK (payment_method IN ('upi', 'cod', 'pay_at_pickup')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  inventory_id UUID REFERENCES store_inventory(id) ON DELETE SET NULL,
  item_name VARCHAR(180) NOT NULL,
  requested_qty DOUBLE PRECISION NOT NULL,
  confirmed_qty DOUBLE PRECISION NOT NULL,
  unit VARCHAR(30) NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL,
  line_total NUMERIC(10, 2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'partial', 'unavailable', 'substituted')),
  alternative_suggestion VARCHAR(180),
  shopkeeper_note TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES users(id),
  method VARCHAR(20) NOT NULL CHECK (method IN ('upi', 'cod', 'pay_at_pickup')),
  provider VARCHAR(30) NOT NULL DEFAULT 'razorpay_sandbox',
  provider_order_id VARCHAR(120),
  provider_payment_id VARCHAR(120),
  upi_vpa VARCHAR(120),
  amount NUMERIC(10, 2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  status VARCHAR(20) NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'authorized', 'captured', 'cod_scheduled', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  channel VARCHAR(20) NOT NULL DEFAULT 'push' CHECK (channel IN ('push', 'sms', 'whatsapp', 'in_app')),
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS demand_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_name_normalized VARCHAR(160) NOT NULL,
  was_out_of_stock BOOLEAN NOT NULL DEFAULT FALSE,
  quantity DOUBLE PRECISION NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
