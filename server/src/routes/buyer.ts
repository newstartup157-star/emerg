import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireRole('buyer'));

router.get('/profile', (req, res) => {
  const db = getDb();
  const user = db
    .prepare('SELECT id, phone, email, name, role, preferred_language, created_at FROM users WHERE id = ?')
    .get(req.user!.id);
  const profile = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user!.id) || null;
  const addresses = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(req.user!.id);
  res.json({ user, buyer_profile: profile, addresses });
});

router.put('/profile', (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(120).optional(),
    email: z.string().email().optional().or(z.literal('')),
    preferred_language: z.string().min(2).max(15).optional(),
    default_address_line: z.string().min(4).max(300).optional(),
    landmark: z.string().max(150).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid buyer profile update', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const d = parsed.data;
  db.prepare(`
    UPDATE users SET
      name = COALESCE(?, name),
      email = COALESCE(?, email),
      preferred_language = COALESCE(?, preferred_language)
    WHERE id = ?
  `).run(d.name?.trim() || null, d.email?.trim() || null, d.preferred_language || null, req.user!.id);

  if (d.default_address_line || d.lat !== undefined || d.lng !== undefined) {
    db.prepare(`
      INSERT INTO buyer_profiles (user_id, default_address_line, landmark, lat, lng)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        default_address_line = COALESCE(excluded.default_address_line, buyer_profiles.default_address_line),
        landmark = COALESCE(excluded.landmark, buyer_profiles.landmark),
        lat = COALESCE(excluded.lat, buyer_profiles.lat),
        lng = COALESCE(excluded.lng, buyer_profiles.lng),
        updated_at = datetime('now')
    `).run(
      req.user!.id,
      d.default_address_line || null,
      d.landmark || null,
      d.lat ?? null,
      d.lng ?? null
    );
  }

  const user = db
    .prepare('SELECT id, phone, email, name, role, preferred_language, created_at FROM users WHERE id = ?')
    .get(req.user!.id);
  const profile = db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(req.user!.id) || null;
  res.json({ user, buyer_profile: profile });
});

router.get('/addresses', (req, res) => {
  const db = getDb();
  const addresses = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(req.user!.id);
  res.json({ addresses });
});

router.post('/addresses', (req, res) => {
  const schema = z.object({
    label: z.string().min(1).max(50).default('Home'),
    address_line: z.string().min(4).max(300),
    landmark: z.string().max(150).optional(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    is_default: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid address fields', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  if (parsed.data.is_default) {
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
  }
  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO addresses (id, user_id, label, address_line, landmark, lat, lng, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    req.user!.id,
    parsed.data.label,
    parsed.data.address_line,
    parsed.data.landmark || null,
    parsed.data.lat,
    parsed.data.lng,
    parsed.data.is_default ? 1 : 0
  );
  const address = db.prepare('SELECT * FROM addresses WHERE id = ?').get(id);
  res.status(201).json({ address });
});

router.delete('/addresses/:id', (req, res) => {
  const db = getDb();
  const result = db
    .prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?')
    .run(String(req.params.id), req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Address not found' });
    return;
  }
  res.json({ ok: true });
});

router.get('/orders', (req, res) => {
  const db = getDb();
  const orderIds = db
    .prepare('SELECT id FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(req.user!.id) as Array<{ id: string }>;
  const orders = orderIds.map((row) => {
    const order = db
      .prepare(`
        SELECT o.*, s.name AS store_name, s.address AS store_address, s.phone AS store_phone,
               u.name AS customer_name, u.phone AS customer_phone
        FROM orders o JOIN stores s ON s.id = o.store_id JOIN users u ON u.id = o.customer_id
        WHERE o.id = ?
      `)
      .get(row.id) as Record<string, unknown>;
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(row.id);
    return { ...order, items };
  });
  res.json({ orders });
});

export default router;
