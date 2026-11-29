-- Voice Kirana Udhaar (Khata / Ledger) Migration (SQLite 3)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS customer_udhaar (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  balance REAL NOT NULL DEFAULT 0.0,
  credit_limit REAL NOT NULL DEFAULT 5000.0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'blocked')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(store_id, customer_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_udhaar_store ON customer_udhaar (store_id, customer_id);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  supplier_code TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  contact_person TEXT,
  category TEXT NOT NULL DEFAULT 'General Supplies',
  balance REAL NOT NULL DEFAULT 0.0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(store_id, supplier_code)
);

CREATE INDEX IF NOT EXISTS idx_suppliers_store ON suppliers (store_id);

CREATE TABLE IF NOT EXISTS udhaar_transactions (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'supplier')),
  party_id TEXT NOT NULL,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('credit_added', 'payment_settled', 'order_billed', 'supply_received')),
  amount REAL NOT NULL CHECK (amount > 0),
  balance_before REAL NOT NULL DEFAULT 0.0,
  balance_after REAL NOT NULL,
  notes TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_udhaar_tx_party ON udhaar_transactions (store_id, party_type, party_id, created_at);

CREATE TABLE IF NOT EXISTS supplier_receipts (
  id TEXT PRIMARY KEY,
  receipt_number TEXT NOT NULL UNIQUE,
  store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  items_json TEXT NOT NULL DEFAULT '[]',
  supply_amount REAL NOT NULL,
  previous_udhaar REAL NOT NULL DEFAULT 0.0,
  total_due REAL NOT NULL,
  paid_amount REAL NOT NULL DEFAULT 0.0,
  new_udhaar_balance REAL NOT NULL,
  payment_method TEXT DEFAULT 'unpaid',
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sup_receipts_store ON supplier_receipts (store_id, supplier_id, created_at);
