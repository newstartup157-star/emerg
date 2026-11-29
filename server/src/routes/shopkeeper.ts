import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireRole('shopkeeper', 'admin'));

router.get('/profile', (req, res) => {
  const db = getDb();
  const user = db
    .prepare('SELECT id, phone, email, name, role, preferred_language, created_at FROM users WHERE id = ?')
    .get(req.user!.id);
  const shopkeeperProfile =
    db.prepare('SELECT * FROM shopkeeper_profiles WHERE user_id = ?').get(req.user!.id) || null;
  const stores =
    req.user!.role === 'admin'
      ? db.prepare('SELECT * FROM stores ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM stores WHERE owner_id = ? ORDER BY created_at DESC').all(req.user!.id);
  res.json({ user, shopkeeper_profile: shopkeeperProfile, stores });
});

router.put('/profile', (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(120).optional(),
    email: z.string().email().optional().or(z.literal('')),
    preferred_language: z.string().optional(),
    gst_number: z.string().max(30).optional(),
    photo_url: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid shopkeeper profile update' });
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

  if (d.gst_number !== undefined || d.photo_url !== undefined) {
    db.prepare(`
      INSERT INTO shopkeeper_profiles (user_id, gst_number, photo_url)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        gst_number = COALESCE(excluded.gst_number, shopkeeper_profiles.gst_number),
        photo_url = COALESCE(excluded.photo_url, shopkeeper_profiles.photo_url),
        updated_at = datetime('now')
    `).run(req.user!.id, d.gst_number || null, d.photo_url || null);
  }

  const user = db
    .prepare('SELECT id, phone, email, name, role, preferred_language, created_at FROM users WHERE id = ?')
    .get(req.user!.id);
  const shopkeeperProfile =
    db.prepare('SELECT * FROM shopkeeper_profiles WHERE user_id = ?').get(req.user!.id) || null;
  res.json({ user, shopkeeper_profile: shopkeeperProfile });
});

router.get('/orders', (req, res) => {
  const db = getDb();
  const orderIds = db
    .prepare(`
      SELECT o.id FROM orders o
      JOIN stores s ON s.id = o.store_id
      WHERE s.owner_id = ?
      ORDER BY o.created_at DESC LIMIT 50
    `)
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
