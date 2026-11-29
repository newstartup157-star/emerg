import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { sendNotification } from '../services/notifications.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/stores', (_req, res) => {
  const db = getDb();
  const stores = db
    .prepare(`
      SELECT s.*, u.name AS owner_name, u.phone AS owner_phone,
             (SELECT COUNT(*) FROM store_inventory si WHERE si.store_id = s.id) AS sku_count,
             (SELECT COUNT(*) FROM orders o WHERE o.store_id = s.id) AS order_count
      FROM stores s
      JOIN users u ON u.id = s.owner_id
      ORDER BY CASE s.approval_status WHEN 'pending' THEN 0 ELSE 1 END, s.created_at DESC
    `)
    .all();
  res.json({ stores });
});

router.patch('/stores/:id/approval', (req, res) => {
  const schema = z.object({
    approval_status: z.enum(['approved', 'rejected', 'suspended', 'pending']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid approval status' });
    return;
  }

  const db = getDb();
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(String(req.params.id)) as
    | { id: string; owner_id: string; name: string }
    | undefined;
  if (!store) {
    res.status(404).json({ error: 'Store not found' });
    return;
  }

  db.prepare('UPDATE stores SET approval_status = ? WHERE id = ?').run(
    parsed.data.approval_status,
    String(req.params.id)
  );
  const verificationStatus =
    parsed.data.approval_status === 'pending' ? 'pending_verification' : parsed.data.approval_status;
  db.prepare("UPDATE shopkeeper_profiles SET verification_status = ?, updated_at = datetime('now') WHERE user_id = ?").run(
    verificationStatus,
    store.owner_id
  );

  sendNotification(db, {
    userId: store.owner_id,
    title: `Store ${parsed.data.approval_status.toUpperCase()}`,
    body: `Your store "${store.name}" status was updated to ${parsed.data.approval_status} by Admin.`,
    channels: ['in_app', 'push'],
  });

  const updated = db.prepare('SELECT * FROM stores WHERE id = ?').get(String(req.params.id));
  res.json({ store: updated });
});

router.get('/orders', (_req, res) => {
  const db = getDb();
  const orders = db
    .prepare(`
      SELECT o.*, s.name AS store_name, u.name AS customer_name, u.phone AS customer_phone
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      JOIN users u ON u.id = o.customer_id
      ORDER BY o.created_at DESC
      LIMIT 100
    `)
    .all();

  const metrics = db
    .prepare(`
      SELECT
        (SELECT COUNT(*) FROM stores WHERE approval_status = 'approved') AS approved_stores,
        (SELECT COUNT(*) FROM stores WHERE approval_status = 'pending') AS pending_stores,
        (SELECT COUNT(*) FROM orders) AS total_orders,
        (SELECT COALESCE(SUM(final_total), 0) FROM orders WHERE status NOT IN ('rejected', 'cancelled')) AS gmv_inr
    `)
    .get();

  res.json({ orders, metrics });
});

export default router;
