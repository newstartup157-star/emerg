-- Voice Kirana Portal & Auth Migration (SQLite 3)
-- Safe idempotent migration for buyer_profiles, shopkeeper_profiles, otp_codes, sessions, and role='buyer'

PRAGMA foreign_keys = OFF;

-- Recreate users table with role CHECK ('buyer', 'shopkeeper', 'admin') and email/password_hash
CREATE TABLE IF NOT EXISTS users_v2 (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('buyer', 'shopkeeper', 'admin')),
  preferred_language TEXT NOT NULL DEFAULT 'hi-en',
  otp_hash TEXT,
  otp_expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO users_v2 (id, phone, name, role, preferred_language, otp_hash, otp_expires_at, created_at)
SELECT
  id,
  phone,
  name,
  CASE WHEN role = 'customer' THEN 'buyer' ELSE role END,
  preferred_language,
  otp_hash,
  otp_expires_at,
  created_at
FROM users;

DROP TABLE IF EXISTS users;
ALTER TABLE users_v2 RENAME TO users;

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS buyer_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  default_address_line TEXT,
  landmark TEXT,
  lat REAL,
  lng REAL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shopkeeper_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  store_id TEXT REFERENCES stores(id) ON DELETE SET NULL,
  gst_number TEXT,
  photo_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending_verification'
    CHECK (verification_status IN ('pending_verification', 'approved', 'rejected', 'suspended')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('buyer', 'shopkeeper', 'admin')),
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_otp_phone_created ON otp_codes (phone, created_at);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  remember_me INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id, revoked_at);
