import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { getDb } from './client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function runMigrations(db: DatabaseSync = getDb()): void {
  const basePath = path.resolve(__dirname, '../../../database/migrations/002_sqlite_schema.sql');
  const baseSql = fs.readFileSync(basePath, 'utf-8');
  db.exec(baseSql);

  // Apply 003 portal & auth schema migration if buyer_profiles/otp_codes/sessions aren't present
  // or if users table still carries legacy 'customer' constraint.
  const hasOtpCodes = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='otp_codes'")
    .get();
  const usersSqlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'")
    .get() as { sql?: string } | undefined;

  const needsPortalMigration =
    !hasOtpCodes || !usersSqlRow?.sql || usersSqlRow.sql.includes("'customer'");

  if (needsPortalMigration) {
    const portalPath = path.resolve(__dirname, '../../../database/migrations/003_portals_auth_sqlite.sql');
    const portalSql = fs.readFileSync(portalPath, 'utf-8');
    db.exec(portalSql);
  }

  // Apply 005 Udhaar (Khata & Ledger) schema migration
  const udhaarPath = path.resolve(__dirname, '../../../database/migrations/005_udhaar_ledger_sqlite.sql');
  if (fs.existsSync(udhaarPath)) {
    const udhaarSql = fs.readFileSync(udhaarPath, 'utf-8');
    db.exec(udhaarSql);
  }

  // Apply 006 Griha Udyog (Homemade Papad) schema migration
  const grihaPath = path.resolve(__dirname, '../../../database/migrations/006_griha_udyog_papad.sql');
  if (fs.existsSync(grihaPath)) {
    const grihaSql = fs.readFileSync(grihaPath, 'utf-8');
    db.exec(grihaSql);
  }

  // Ensure orders table has previous_udhaar and total_with_udhaar columns
  try {
    const orderCols = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
    const colNames = new Set(orderCols.map((c) => c.name));
    if (!colNames.has('previous_udhaar')) {
      db.exec('ALTER TABLE orders ADD COLUMN previous_udhaar REAL NOT NULL DEFAULT 0.0');
    }
    if (!colNames.has('total_with_udhaar')) {
      db.exec('ALTER TABLE orders ADD COLUMN total_with_udhaar REAL NOT NULL DEFAULT 0.0');
    }
  } catch {
    // ignore if table structure check fails
  }
}

if (process.argv[1] && process.argv[1].endsWith('migrate.ts')) {
  runMigrations();
  console.log('SQLite migrations (002 + 003 portals/auth) applied successfully.');
}
