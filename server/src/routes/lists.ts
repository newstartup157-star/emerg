import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('buyer'));

const ListItemInputSchema = z.object({
  id: z.string().optional(),
  raw_text: z.string().default(''),
  product_name_normalized: z.string().min(1).max(160),
  quantity: z.number().positive(),
  unit: z.string().min(1).max(30),
  brand_preference: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1).default(1),
  needs_confirmation: z.boolean().default(false),
});

const CreateOrUpdateListSchema = z.object({
  title: z.string().min(1).max(160).default('My Grocery List'),
  source_transcript: z.string().nullable().optional(),
  source_language: z.string().optional().default('hi-en'),
  budget_limit: z.number().positive().nullable().optional(),
  items: z.array(ListItemInputSchema).min(1),
});

router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const lists = db
    .prepare('SELECT * FROM shopping_lists WHERE customer_id = ? ORDER BY updated_at DESC LIMIT 20')
    .all(req.user!.id) as Array<{ id: string }>;

  const getItems = db.prepare('SELECT * FROM list_items WHERE list_id = ? ORDER BY sort_order ASC');
  const hydrated = lists.map((list) => ({
    ...list,
    items: getItems.all(list.id),
  }));
  res.json({ lists: hydrated });
});

router.post('/', requireAuth, (req, res) => {
  const parsed = CreateOrUpdateListSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid shopping list payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const listId = crypto.randomUUID();
  db.prepare(
    'INSERT INTO shopping_lists (id, customer_id, title, source_transcript, source_language, budget_limit) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    listId,
    req.user!.id,
    parsed.data.title,
    parsed.data.source_transcript || null,
    parsed.data.source_language,
    parsed.data.budget_limit || null
  );

  const insertItem = db.prepare(`
    INSERT INTO list_items (
      id, list_id, sort_order, raw_text, product_name_normalized,
      quantity, unit, brand_preference, confidence, needs_confirmation
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  parsed.data.items.forEach((item, index) => {
    insertItem.run(
      crypto.randomUUID(),
      listId,
      index,
      item.raw_text || item.product_name_normalized,
      item.product_name_normalized,
      item.quantity,
      item.unit,
      item.brand_preference || null,
      item.confidence,
      item.needs_confirmation ? 1 : 0
    );
  });

  const list = db.prepare('SELECT * FROM shopping_lists WHERE id = ?').get(listId);
  const items = db.prepare('SELECT * FROM list_items WHERE list_id = ? ORDER BY sort_order ASC').all(listId);
  res.status(201).json({ list: { ...(list as object), items } });
});

router.put('/:id', requireAuth, (req, res) => {
  const listId = String(req.params.id);
  const parsed = CreateOrUpdateListSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid list update', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM shopping_lists WHERE id = ? AND customer_id = ?')
    .get(listId, req.user!.id);

  if (!existing) {
    res.status(404).json({ error: 'Shopping list not found' });
    return;
  }

  db.prepare(
    "UPDATE shopping_lists SET title = ?, source_transcript = ?, budget_limit = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(
    parsed.data.title,
    parsed.data.source_transcript || null,
    parsed.data.budget_limit || null,
    listId
  );

  db.prepare('DELETE FROM list_items WHERE list_id = ?').run(listId);

  const insertItem = db.prepare(`
    INSERT INTO list_items (
      id, list_id, sort_order, raw_text, product_name_normalized,
      quantity, unit, brand_preference, confidence, needs_confirmation
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  parsed.data.items.forEach((item, index) => {
    insertItem.run(
      crypto.randomUUID(),
      listId,
      index,
      item.raw_text || item.product_name_normalized,
      item.product_name_normalized,
      item.quantity,
      item.unit,
      item.brand_preference || null,
      item.confidence,
      item.needs_confirmation ? 1 : 0
    );
  });

  const list = db.prepare('SELECT * FROM shopping_lists WHERE id = ?').get(listId);
  const items = db.prepare('SELECT * FROM list_items WHERE list_id = ? ORDER BY sort_order ASC').all(listId);
  res.json({ list: { ...(list as object), items } });
});

router.delete('/:id', requireAuth, (req, res) => {
  const listId = String(req.params.id);
  const db = getDb();
  const result = db
    .prepare('DELETE FROM shopping_lists WHERE id = ? AND customer_id = ?')
    .run(listId, req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Shopping list not found' });
    return;
  }
  res.json({ ok: true });
});

export default router;
