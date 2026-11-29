import { Router } from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { haversineKm, type StoreRow } from '../services/quotation.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Nearby approved stores using geolocation (Haversine in SQLite / ST_Distance in PostGIS)
router.get('/nearby', (req, res) => {
  const lat = Number(req.query.lat ?? 28.6139);
  const lng = Number(req.query.lng ?? 77.209);
  const radiusKm = Number(req.query.radius_km ?? 10);

  const db = getDb();
  const stores = db
    .prepare("SELECT * FROM stores WHERE approval_status = 'approved'")
    .all() as unknown as StoreRow[];

  const enriched = stores
    .map((s) => {
      const distanceKm = haversineKm(lat, lng, s.lat, s.lng);
      return {
        ...s,
        languages: JSON.parse(s.languages_json || '["hi","en"]'),
        distance_km: distanceKm,
        within_delivery_radius: distanceKm <= s.delivery_radius_km,
      };
    })
    .filter((s) => s.distance_km <= radiusKm)
    .sort((a, b) => a.distance_km - b.distance_km);

  res.json({ stores: enriched, center: { lat, lng, radius_km: radiusKm } });
});

// Shopkeeper: get own store(s)
router.get('/my', requireAuth, requireRole('shopkeeper', 'admin'), (req, res) => {
  const db = getDb();
  const stores =
    req.user!.role === 'admin'
      ? db.prepare('SELECT * FROM stores ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM stores WHERE owner_id = ? ORDER BY created_at DESC').all(req.user!.id);
  res.json({ stores });
});

// Shopkeeper: register new store (requires admin approval)
router.post('/', requireAuth, requireRole('shopkeeper', 'admin'), (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(160),
    address: z.string().min(5).max(300),
    phone: z.string().min(10).max(20),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    opening_hours: z.string().default('07:00 - 22:00'),
    delivery_radius_km: z.number().positive().default(3),
    delivery_fee: z.number().min(0).default(20),
    min_order_amount: z.number().min(0).default(100),
    delivery_available: z.boolean().default(true),
    pickup_available: z.boolean().default(true),
    languages: z.array(z.string()).default(['hi', 'en', 'hi-en']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid store profile', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO stores (
      id, owner_id, name, address, phone, lat, lng, opening_hours,
      delivery_available, pickup_available, delivery_radius_km, delivery_fee,
      min_order_amount, languages_json, approval_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.user!.id,
    parsed.data.name,
    parsed.data.address,
    parsed.data.phone,
    parsed.data.lat,
    parsed.data.lng,
    parsed.data.opening_hours,
    parsed.data.delivery_available ? 1 : 0,
    parsed.data.pickup_available ? 1 : 0,
    parsed.data.delivery_radius_km,
    parsed.data.delivery_fee,
    parsed.data.min_order_amount,
    JSON.stringify(parsed.data.languages),
    req.user!.role === 'admin' ? 'approved' : 'pending'
  );

  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(id);
  res.status(201).json({ store });
});

// Shopkeeper: update store profile
router.put('/:id', requireAuth, requireRole('shopkeeper', 'admin'), (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(160).optional(),
    address: z.string().min(4).max(300).optional(),
    phone: z.string().min(8).max(20).optional(),
    opening_hours: z.string().optional(),
    is_open: z.boolean().optional(),
    delivery_available: z.boolean().optional(),
    pickup_available: z.boolean().optional(),
    delivery_radius_km: z.number().positive().optional(),
    delivery_fee: z.number().min(0).optional(),
    languages: z.array(z.string()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(String(req.params.id)) as StoreRow | undefined;
  if (!store) {
    res.status(404).json({ error: 'Store not found' });
    return;
  }
  if (req.user!.role !== 'admin' && store.owner_id !== req.user!.id) {
    res.status(403).json({ error: 'You do not own this store' });
    return;
  }

  const d = parsed.data;
  db.prepare(`
    UPDATE stores SET
      name = COALESCE(?, name),
      address = COALESCE(?, address),
      phone = COALESCE(?, phone),
      opening_hours = COALESCE(?, opening_hours),
      is_open = COALESCE(?, is_open),
      delivery_available = COALESCE(?, delivery_available),
      pickup_available = COALESCE(?, pickup_available),
      delivery_radius_km = COALESCE(?, delivery_radius_km),
      delivery_fee = COALESCE(?, delivery_fee),
      languages_json = COALESCE(?, languages_json)
    WHERE id = ?
  `).run(
    d.name ?? null,
    d.address ?? null,
    d.phone ?? null,
    d.opening_hours ?? null,
    d.is_open === undefined ? null : d.is_open ? 1 : 0,
    d.delivery_available === undefined ? null : d.delivery_available ? 1 : 0,
    d.pickup_available === undefined ? null : d.pickup_available ? 1 : 0,
    d.delivery_radius_km ?? null,
    d.delivery_fee ?? null,
    d.languages ? JSON.stringify(d.languages) : null,
    String(req.params.id)
  );

  const updated = db.prepare('SELECT * FROM stores WHERE id = ?').get(String(req.params.id));
  res.json({ store: updated });
});

// Inventory list
router.get('/:id/inventory', (req, res) => {
  const db = getDb();
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const items = search
    ? db
        .prepare(
          `SELECT * FROM store_inventory WHERE store_id = ? AND (LOWER(sku_name) LIKE ? OR LOWER(COALESCE(brand, '')) LIKE ? OR LOWER(aliases_text) LIKE ?) ORDER BY sku_name ASC`
        )
        .all(String(req.params.id), `%${search}%`, `%${search}%`, `%${search}%`)
    : db.prepare('SELECT * FROM store_inventory WHERE store_id = ? ORDER BY category ASC, sku_name ASC').all(String(req.params.id));

  res.json({ items });
});

const InventoryItemSchema = z.object({
  sku_name: z.string().min(1).max(180),
  brand: z.string().max(100).nullable().optional(),
  category: z.string().min(1).max(80).default('Groceries'),
  pack_size: z.number().positive().default(1),
  unit: z.string().min(1).max(30),
  price: z.number().min(0),
  stock_qty: z.number().min(0),
  in_stock: z.boolean().default(true),
  aliases_text: z.string().default(''),
});

router.post('/:id/inventory', requireAuth, requireRole('shopkeeper', 'admin'), (req, res) => {
  const parsed = InventoryItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid inventory item', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(String(req.params.id)) as StoreRow | undefined;
  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden or store not found' });
    return;
  }

  const id = crypto.randomUUID();
  const d = parsed.data;
  db.prepare(`
    INSERT INTO store_inventory (id, store_id, sku_name, brand, category, pack_size, unit, price, stock_qty, in_stock, aliases_text)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    String(req.params.id),
    d.sku_name,
    d.brand || null,
    d.category,
    d.pack_size,
    d.unit,
    d.price,
    d.stock_qty,
    d.in_stock && d.stock_qty > 0 ? 1 : 0,
    d.aliases_text
  );

  const item = db.prepare('SELECT * FROM store_inventory WHERE id = ?').get(id);
  res.status(201).json({ item });
});

router.put('/:id/inventory/:itemId', requireAuth, requireRole('shopkeeper', 'admin'), (req, res) => {
  const parsed = InventoryItemSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid inventory update' });
    return;
  }

  const db = getDb();
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(String(req.params.id)) as StoreRow | undefined;
  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden or store not found' });
    return;
  }

  const d = parsed.data;
  db.prepare(`
    UPDATE store_inventory SET
      sku_name = COALESCE(?, sku_name),
      brand = COALESCE(?, brand),
      category = COALESCE(?, category),
      pack_size = COALESCE(?, pack_size),
      unit = COALESCE(?, unit),
      price = COALESCE(?, price),
      stock_qty = COALESCE(?, stock_qty),
      in_stock = COALESCE(?, in_stock),
      aliases_text = COALESCE(?, aliases_text),
      updated_at = datetime('now')
    WHERE id = ? AND store_id = ?
  `).run(
    d.sku_name ?? null,
    d.brand === undefined ? null : d.brand,
    d.category ?? null,
    d.pack_size ?? null,
    d.unit ?? null,
    d.price ?? null,
    d.stock_qty ?? null,
    d.in_stock === undefined ? null : d.in_stock ? 1 : 0,
    d.aliases_text ?? null,
    String(req.params.itemId),
    String(req.params.id)
  );

  const item = db.prepare('SELECT * FROM store_inventory WHERE id = ? AND store_id = ?').get(String(req.params.itemId), String(req.params.id));
  if (!item) {
    res.status(404).json({ error: 'Inventory item not found' });
    return;
  }
  res.json({ item });
});

router.delete('/:id/inventory/:itemId', requireAuth, requireRole('shopkeeper', 'admin'), (req, res) => {
  const db = getDb();
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(String(req.params.id)) as StoreRow | undefined;
  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden or store not found' });
    return;
  }

  const resDel = db
    .prepare('DELETE FROM store_inventory WHERE id = ? AND store_id = ?')
    .run(String(req.params.itemId), String(req.params.id));
  if (resDel.changes === 0) {
    res.status(404).json({ error: 'Inventory item not found' });
    return;
  }
  res.json({ ok: true });
});

// Bulk CSV / Excel upload
router.post(
  '/:id/inventory/bulk-upload',
  requireAuth,
  requireRole('shopkeeper', 'admin'),
  upload.single('file'),
  (req, res) => {
    const db = getDb();
    const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(String(req.params.id)) as StoreRow | undefined;
    if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
      res.status(403).json({ error: 'Forbidden or store not found' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please upload a .csv or .xlsx file in field "file"' });
      return;
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    const findExisting = db.prepare('SELECT id FROM store_inventory WHERE store_id = ? AND LOWER(sku_name) = LOWER(?)');
    const insertStmt = db.prepare(`
      INSERT INTO store_inventory (id, store_id, sku_name, brand, category, pack_size, unit, price, stock_qty, in_stock, aliases_text)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateStmt = db.prepare(`
      UPDATE store_inventory SET price = ?, stock_qty = ?, unit = ?, pack_size = ?, in_stock = ?, updated_at = datetime('now')
      WHERE id = ?
    `);

    for (const row of rows) {
      const skuName = String(row.sku_name || row.name || row.product || '').trim();
      const price = Number(row.price);
      const stockQty = Number(row.stock_qty ?? row.stock ?? 0);
      const unit = String(row.unit || 'piece').trim();
      const packSize = Number(row.pack_size || 1);
      if (!skuName || Number.isNaN(price) || price < 0) {
        skipped++;
        continue;
      }

      const existing = findExisting.get(String(req.params.id), skuName) as { id: string } | undefined;
      if (existing) {
        updateStmt.run(price, Math.max(0, stockQty), unit, packSize > 0 ? packSize : 1, stockQty > 0 ? 1 : 0, existing.id);
        updated++;
      } else {
        insertStmt.run(
          crypto.randomUUID(),
          String(req.params.id),
          skuName,
          row.brand ? String(row.brand) : null,
          String(row.category || 'Groceries'),
          packSize > 0 ? packSize : 1,
          unit,
          price,
          Math.max(0, stockQty),
          stockQty > 0 ? 1 : 0,
          String(row.aliases || row.aliases_text || '')
        );
        inserted++;
      }
    }

    res.json({ ok: true, total_rows: rows.length, inserted, updated, skipped });
  }
);

// Shopkeeper demand insights
router.get('/:id/insights', requireAuth, requireRole('shopkeeper', 'admin'), (req, res) => {
  const db = getDb();
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(String(req.params.id)) as StoreRow | undefined;
  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden or store not found' });
    return;
  }

  const topSelling = db
    .prepare(`
      SELECT oi.item_name, SUM(oi.confirmed_qty) AS total_qty, COUNT(DISTINCT oi.order_id) AS order_count,
             SUM(oi.line_total) AS revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE o.store_id = ? AND o.status != 'rejected' AND o.status != 'cancelled' AND oi.status != 'unavailable'
      GROUP BY oi.item_name
      ORDER BY total_qty DESC
      LIMIT 8
    `)
    .all(String(req.params.id));

  const outOfStockRequests = db
    .prepare(`
      SELECT product_name_normalized AS item_name, COUNT(*) AS request_count, SUM(quantity) AS total_requested_qty
      FROM demand_events
      WHERE store_id = ? AND was_out_of_stock = 1
      GROUP BY product_name_normalized
      ORDER BY request_count DESC
      LIMIT 8
    `)
    .all(String(req.params.id));

  const dailySummary = db
    .prepare(`
      SELECT COUNT(*) AS orders_today, COALESCE(SUM(final_total), 0) AS revenue_today
      FROM orders
      WHERE store_id = ? AND date(created_at) = date('now') AND status NOT IN ('rejected', 'cancelled')
    `)
    .get(String(req.params.id));

  const weeklySummary = db
    .prepare(`
      SELECT COUNT(*) AS orders_week, COALESCE(SUM(final_total), 0) AS revenue_week
      FROM orders
      WHERE store_id = ? AND created_at >= datetime('now', '-7 days') AND status NOT IN ('rejected', 'cancelled')
    `)
    .get(String(req.params.id));

  const dailyTrend = db
    .prepare(`
      SELECT date(created_at) AS day, COUNT(*) AS orders_count, COALESCE(SUM(final_total), 0) AS revenue
      FROM orders
      WHERE store_id = ? AND created_at >= datetime('now', '-7 days')
      GROUP BY date(created_at)
      ORDER BY day ASC
    `)
    .all(String(req.params.id));

  res.json({
    top_selling: topSelling,
    out_of_stock_requests: outOfStockRequests,
    daily_summary: dailySummary,
    weekly_summary: weeklySummary,
    daily_trend: dailyTrend,
  });
});

export default router;
