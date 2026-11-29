import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { generateQuotationsForStores } from '../services/quotation.js';

const router = Router();
router.use(requireAuth, requireRole('buyer'));

const CompareQuotesSchema = z.object({
  list_id: z.string().optional(),
  store_ids: z.array(z.string()).min(1).max(5),
  lat: z.number().optional(),
  lng: z.number().optional(),
  items: z
    .array(
      z.object({
        raw_text: z.string().default(''),
        product_name_normalized: z.string().min(1),
        quantity: z.number().positive(),
        unit: z.string().min(1),
        brand_preference: z.string().nullable().optional(),
        confidence: z.number().default(1),
      })
    )
    .optional(),
});

router.post('/compare', requireAuth, (req, res) => {
  const parsed = CompareQuotesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quote comparison request', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  let listId = parsed.data.list_id;

  // Allow quoting inline items by persisting a working list first
  if (!listId && parsed.data.items && parsed.data.items.length > 0) {
    const newListId = crypto.randomUUID();
    listId = newListId;
    db.prepare('INSERT INTO shopping_lists (id, customer_id, title) VALUES (?, ?, ?)').run(
      newListId,
      req.user!.id,
      'Quick Voice List'
    );
    const insertItem = db.prepare(`
      INSERT INTO list_items (
        id, list_id, sort_order, raw_text, product_name_normalized,
        quantity, unit, brand_preference, confidence, needs_confirmation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);
    parsed.data.items.forEach((it, idx) => {
      insertItem.run(
        crypto.randomUUID(),
        newListId,
        idx,
        it.raw_text || it.product_name_normalized,
        it.product_name_normalized,
        it.quantity,
        it.unit,
        it.brand_preference || null,
        it.confidence
      );
    });
  }

  if (!listId) {
    res.status(400).json({ error: 'Provide either list_id or items to generate quotes.' });
    return;
  }

  try {
    const quotations = generateQuotationsForStores(
      db,
      req.user!.id,
      listId,
      parsed.data.store_ids,
      parsed.data.lat,
      parsed.data.lng
    );
    res.json({ list_id: listId, quotations });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export default router;
