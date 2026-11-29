import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { broadcastToStore, broadcastToUser } from '../services/realtime.js';
import { sendNotification } from '../services/notifications.js';
import { generateInvoicePdf } from '../services/pdf.js';

const router = Router();

function hydrateOrder(db: ReturnType<typeof getDb>, orderId: string) {
  const order = db
    .prepare(`
      SELECT o.*, s.name AS store_name, s.address AS store_address, s.phone AS store_phone,
             s.owner_id AS store_owner_id, u.name AS customer_name, u.phone AS customer_phone
      FROM orders o
      JOIN stores s ON s.id = o.store_id
      JOIN users u ON u.id = o.customer_id
      WHERE o.id = ?
    `)
    .get(orderId) as Record<string, unknown> | undefined;

  if (!order) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
  const payment = db.prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1').get(orderId);

  const udhaarRow = db
    .prepare('SELECT balance FROM customer_udhaar WHERE store_id = ? AND customer_id = ?')
    .get(order.store_id as string, order.customer_id as string) as { balance?: number } | undefined;
  const customerUdhaar = Number((udhaarRow?.balance || 0).toFixed(2));
  const previousUdhaar = Number((Number(order.previous_udhaar) || customerUdhaar).toFixed(2));
  const finalTotal = Number(order.final_total || 0);
  const totalWithUdhaar = Number((finalTotal + previousUdhaar).toFixed(2));

  return {
    ...order,
    items,
    payment: payment || null,
    customer_udhaar: customerUdhaar,
    previous_udhaar: previousUdhaar,
    total_with_udhaar: totalWithUdhaar,
  };
}

router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  let orderIds: Array<{ id: string }> = [];

  if (req.user!.role === 'buyer') {
    orderIds = db
      .prepare('SELECT id FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(req.user!.id) as Array<{ id: string }>;
  } else if (req.user!.role === 'shopkeeper') {
    orderIds = db
      .prepare(`
        SELECT o.id FROM orders o
        JOIN stores s ON s.id = o.store_id
        WHERE s.owner_id = ?
        ORDER BY o.created_at DESC LIMIT 50
      `)
      .all(req.user!.id) as Array<{ id: string }>;
  } else {
    orderIds = db.prepare('SELECT id FROM orders ORDER BY created_at DESC LIMIT 100').all() as Array<{ id: string }>;
  }

  const orders = orderIds.map((row) => hydrateOrder(db, row.id)).filter(Boolean);
  res.json({ orders });
});

router.get('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const order = hydrateOrder(db, String(req.params.id)) as
    | { customer_id: string; store_owner_id: string }
    | null;
  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  if (
    req.user!.role !== 'admin' &&
    order.customer_id !== req.user!.id &&
    order.store_owner_id !== req.user!.id
  ) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  res.json({ order });
});

const CreateOrderSchema = z.object({
  store_id: z.string(),
  quotation_id: z.string().optional(),
  list_id: z.string().optional(),
  fulfillment_type: z.enum(['delivery', 'pickup']).default('delivery'),
  delivery_address: z.string().nullable().optional(),
  customer_note: z.string().max(400).optional(),
  items: z
    .array(
      z.object({
        inventory_id: z.string().nullable().optional(),
        item_name: z.string().min(1),
        requested_qty: z.number().positive(),
        confirmed_qty: z.number().min(0),
        unit: z.string().min(1),
        unit_price: z.number().min(0),
        status: z.enum(['available', 'partial', 'unavailable', 'substituted']).default('available'),
        alternative_suggestion: z.string().nullable().optional(),
      })
    )
    .optional(),
});

router.post('/', requireAuth, requireRole('buyer'), (req, res) => {
  const parsed = CreateOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(parsed.data.store_id) as
    | { id: string; owner_id: string; name: string; delivery_fee: number; approval_status: string }
    | undefined;

  if (!store || store.approval_status !== 'approved') {
    res.status(404).json({ error: 'Approved Kirana store not found' });
    return;
  }

  let itemsToInsert = parsed.data.items || [];
  let listId = parsed.data.list_id || null;

  if (itemsToInsert.length === 0 && parsed.data.quotation_id) {
    const q = db.prepare('SELECT * FROM quotations WHERE id = ?').get(parsed.data.quotation_id) as
      | { list_id: string }
      | undefined;
    if (q) listId = q.list_id;
    const qItems = db
      .prepare('SELECT * FROM quotation_items WHERE quotation_id = ?')
      .all(parsed.data.quotation_id) as Array<{
      inventory_id: string | null;
      requested_name: string;
      matched_name: string | null;
      requested_qty: number;
      fulfilled_qty: number;
      requested_unit: string;
      unit_price: number;
      match_status: 'available' | 'partial' | 'unavailable';
    }>;
    itemsToInsert = qItems.map((qi) => ({
      inventory_id: qi.inventory_id,
      item_name: qi.matched_name || qi.requested_name,
      requested_qty: qi.requested_qty,
      confirmed_qty: qi.fulfilled_qty,
      unit: qi.requested_unit,
      unit_price: qi.unit_price,
      status: qi.match_status,
      alternative_suggestion: null,
    }));
  }

  if (itemsToInsert.length === 0) {
    res.status(400).json({ error: 'Order must contain at least one item' });
    return;
  }

  const orderId = crypto.randomUUID();
  const orderNumber = `VK-${new Date().getFullYear().toString().slice(-2)}${String(Math.floor(10000 + Math.random() * 90000))}`;

  let subtotal = 0;
  for (const it of itemsToInsert) {
    if (it.status !== 'unavailable') {
      subtotal += it.confirmed_qty * it.unit_price;
    }
  }
  subtotal = Number(subtotal.toFixed(2));
  const taxAmount = Number((subtotal * 0.025).toFixed(2));
  const deliveryFee = parsed.data.fulfillment_type === 'delivery' ? store.delivery_fee : 0;
  const finalTotal = Number((subtotal + taxAmount + deliveryFee).toFixed(2));

  const udhaarRow = db
    .prepare('SELECT balance FROM customer_udhaar WHERE store_id = ? AND customer_id = ?')
    .get(store.id, req.user!.id) as { balance?: number } | undefined;
  const customerPrevUdhaar = Number((udhaarRow?.balance || 0).toFixed(2));
  const totalWithUdhaar = Number((finalTotal + customerPrevUdhaar).toFixed(2));

  db.prepare(`
    INSERT INTO orders (
      id, order_number, customer_id, store_id, quotation_id, list_id,
      status, fulfillment_type, delivery_address, customer_note,
      subtotal, tax_amount, delivery_fee, final_total,
      previous_udhaar, total_with_udhaar
    ) VALUES (?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId,
    orderNumber,
    req.user!.id,
    store.id,
    parsed.data.quotation_id || null,
    listId,
    parsed.data.fulfillment_type,
    parsed.data.delivery_address || null,
    parsed.data.customer_note || null,
    subtotal,
    taxAmount,
    deliveryFee,
    finalTotal,
    customerPrevUdhaar,
    totalWithUdhaar
  );

  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (
      id, order_id, inventory_id, item_name, requested_qty, confirmed_qty,
      unit, unit_price, line_total, status, alternative_suggestion
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const it of itemsToInsert) {
    const lineTotal = it.status === 'unavailable' ? 0 : Number((it.confirmed_qty * it.unit_price).toFixed(2));
    insertOrderItem.run(
      crypto.randomUUID(),
      orderId,
      it.inventory_id || null,
      it.item_name,
      it.requested_qty,
      it.confirmed_qty,
      it.unit,
      it.unit_price,
      lineTotal,
      it.status,
      it.alternative_suggestion || null
    );
  }

  const order = hydrateOrder(db, orderId);

  broadcastToStore(store.id, 'order:new', order);
  sendNotification(db, {
    userId: store.owner_id,
    orderId,
    title: `New Order ${orderNumber}`,
    body: `${req.user!.name} sent a ${itemsToInsert.length}-item list (est. ₹${finalTotal}).`,
    channels: ['in_app', 'push'],
  });

  res.status(201).json({ order });
});

// Shopkeeper reviews order items, edits qty/price, marks unavailable, suggests alternatives, confirms final bill
const ShopkeeperReviewSchema = z.object({
  action: z.enum(['accept', 'reject']),
  shopkeeper_note: z.string().max(400).optional(),
  delivery_fee: z.number().min(0).optional(),
  items: z
    .array(
      z.object({
        id: z.string(),
        confirmed_qty: z.number().min(0),
        unit_price: z.number().min(0),
        status: z.enum(['available', 'partial', 'unavailable', 'substituted']),
        alternative_suggestion: z.string().nullable().optional(),
        shopkeeper_note: z.string().nullable().optional(),
      })
    )
    .optional(),
});

router.post('/:id/shopkeeper-review', requireAuth, requireRole('shopkeeper', 'admin'), (req, res) => {
  const parsed = ShopkeeperReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid review payload', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const order = db
    .prepare(`
      SELECT o.*, s.owner_id AS store_owner_id, s.name AS store_name
      FROM orders o JOIN stores s ON s.id = o.store_id
      WHERE o.id = ?
    `)
    .get(String(req.params.id)) as
    | {
        id: string;
        order_number: string;
        customer_id: string;
        store_id: string;
        store_owner_id: string;
        store_name: string;
        delivery_fee: number;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  if (req.user!.role !== 'admin' && order.store_owner_id !== req.user!.id) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  if (parsed.data.action === 'reject') {
    db.prepare(
      "UPDATE orders SET status = 'rejected', shopkeeper_note = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(parsed.data.shopkeeper_note || 'Store could not fulfill this order right now.', order.id);

    const updated = hydrateOrder(db, order.id);
    broadcastToUser(order.customer_id, 'order:updated', updated);
    sendNotification(db, {
      userId: order.customer_id,
      orderId: order.id,
      title: `Order ${order.order_number} Declined`,
      body: parsed.data.shopkeeper_note || `${order.store_name} could not fulfill this order.`,
      channels: ['in_app', 'push', 'sms'],
    });
    res.json({ order: updated });
    return;
  }

  if (parsed.data.items) {
    const updateItem = db.prepare(`
      UPDATE order_items SET
        confirmed_qty = ?,
        unit_price = ?,
        line_total = ?,
        status = ?,
        alternative_suggestion = ?,
        shopkeeper_note = ?
      WHERE id = ? AND order_id = ?
    `);
    for (const item of parsed.data.items) {
      const lineTotal = item.status === 'unavailable' ? 0 : Number((item.confirmed_qty * item.unit_price).toFixed(2));
      updateItem.run(
        item.status === 'unavailable' ? 0 : item.confirmed_qty,
        item.unit_price,
        lineTotal,
        item.status,
        item.alternative_suggestion || null,
        item.shopkeeper_note || null,
        item.id,
        order.id
      );
    }
  }

  const allItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id) as Array<{
    line_total: number;
  }>;
  const subtotal = Number(allItems.reduce((acc, it) => acc + it.line_total, 0).toFixed(2));
  const taxAmount = Number((subtotal * 0.025).toFixed(2));
  const deliveryFee = parsed.data.delivery_fee ?? order.delivery_fee;
  const finalTotal = Number((subtotal + taxAmount + deliveryFee).toFixed(2));

  db.prepare(`
    UPDATE orders SET
      status = 'accepted',
      bill_confirmed = 1,
      subtotal = ?,
      tax_amount = ?,
      delivery_fee = ?,
      final_total = ?,
      shopkeeper_note = COALESCE(?, shopkeeper_note),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(subtotal, taxAmount, deliveryFee, finalTotal, parsed.data.shopkeeper_note || null, order.id);

  const updated = hydrateOrder(db, order.id);
  broadcastToUser(order.customer_id, 'order:updated', updated);
  broadcastToStore(order.store_id, 'order:updated', updated);
  sendNotification(db, {
    userId: order.customer_id,
    orderId: order.id,
    title: `Bill Confirmed for ${order.order_number}`,
    body: `${order.store_name} confirmed your final bill of ₹${finalTotal}. Tap to choose delivery/pickup & pay.`,
    channels: ['in_app', 'push', 'whatsapp'],
  });

  res.json({ order: updated });
});

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  new: ['accepted', 'rejected', 'cancelled'],
  accepted: ['packed', 'cancelled'],
  packed: ['out_for_delivery', 'ready_for_pickup', 'completed'],
  out_for_delivery: ['completed'],
  ready_for_pickup: ['completed'],
  completed: [],
  rejected: [],
  cancelled: [],
};

router.patch('/:id/status', requireAuth, (req, res) => {
  const schema = z.object({
    status: z.enum([
      'new',
      'accepted',
      'packed',
      'out_for_delivery',
      'ready_for_pickup',
      'completed',
      'rejected',
      'cancelled',
    ]),
    fulfillment_type: z.enum(['delivery', 'pickup']).optional(),
    delivery_address: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update' });
    return;
  }

  const db = getDb();
  const order = db
    .prepare('SELECT o.*, s.owner_id AS store_owner_id, s.delivery_fee AS store_delivery_fee FROM orders o JOIN stores s ON s.id = o.store_id WHERE o.id = ?')
    .get(String(req.params.id)) as
    | {
        id: string;
        order_number: string;
        customer_id: string;
        store_id: string;
        store_owner_id: string;
        status: string;
        subtotal: number;
        tax_amount: number;
        store_delivery_fee: number;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  const isCustomer = order.customer_id === req.user!.id;
  const isOwner = order.store_owner_id === req.user!.id;
  if (req.user!.role !== 'admin' && !isCustomer && !isOwner) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const allowed = ALLOWED_TRANSITIONS[order.status] || [];
  if (parsed.data.status !== order.status && !allowed.includes(parsed.data.status)) {
    res.status(400).json({
      error: `Cannot transition order from "${order.status}" to "${parsed.data.status}"`,
    });
    return;
  }

  // Allow customer to switch pickup/delivery before payment/completion
  let deliveryFeeUpdate = '';
  const extraParams: Array<string | number | null> = [];
  if (parsed.data.fulfillment_type) {
    const newFee = parsed.data.fulfillment_type === 'delivery' ? order.store_delivery_fee : 0;
    const newTotal = Number((order.subtotal + order.tax_amount + newFee).toFixed(2));
    deliveryFeeUpdate = ', fulfillment_type = ?, delivery_fee = ?, final_total = ?';
    extraParams.push(parsed.data.fulfillment_type, newFee, newTotal);
  }
  if (parsed.data.delivery_address !== undefined) {
    deliveryFeeUpdate += ', delivery_address = ?';
    extraParams.push(parsed.data.delivery_address);
  }

  db.prepare(`UPDATE orders SET status = ? ${deliveryFeeUpdate}, updated_at = datetime('now') WHERE id = ?`).run(
    parsed.data.status,
    ...extraParams,
    order.id
  );

  // Decrement store inventory when order is packed
  if (parsed.data.status === 'packed' && order.status !== 'packed') {
    const items = db.prepare('SELECT inventory_id, confirmed_qty FROM order_items WHERE order_id = ?').all(order.id) as Array<{
      inventory_id: string | null;
      confirmed_qty: number;
    }>;
    const decStmt = db.prepare(
      'UPDATE store_inventory SET stock_qty = MAX(0, stock_qty - ?), in_stock = CASE WHEN stock_qty - ? > 0 THEN 1 ELSE 0 END WHERE id = ?'
    );
    for (const it of items) {
      if (it.inventory_id && it.confirmed_qty > 0) {
        decStmt.run(it.confirmed_qty, it.confirmed_qty, it.inventory_id);
      }
    }
  }

  const updated = hydrateOrder(db, order.id);
  broadcastToUser(order.customer_id, 'order:updated', updated);
  broadcastToStore(order.store_id, 'order:updated', updated);

  sendNotification(db, {
    userId: order.customer_id,
    orderId: order.id,
    title: `Order ${order.order_number}: ${parsed.data.status.replace(/_/g, ' ')}`,
    body: `Your order status is now "${parsed.data.status.replace(/_/g, ' ')}".`,
    channels: ['in_app', 'push'],
  });

  res.json({ order: updated });
});

// Repeat previous order with 1 tap: clones items into a new editable shopping list
router.post('/:id/repeat', requireAuth, requireRole('buyer'), (req, res) => {
  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND customer_id = ?').get(String(req.params.id), req.user!.id) as
    | { id: string; order_number: string; store_id: string }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id) as Array<{
    item_name: string;
    requested_qty: number;
    unit: string;
  }>;

  const listId = crypto.randomUUID();
  db.prepare('INSERT INTO shopping_lists (id, customer_id, title, source_transcript) VALUES (?, ?, ?, ?)').run(
    listId,
    req.user!.id,
    `Repeat ${order.order_number}`,
    `Repeated from order ${order.order_number}`
  );

  const insertItem = db.prepare(`
    INSERT INTO list_items (
      id, list_id, sort_order, raw_text, product_name_normalized,
      quantity, unit, brand_preference, confidence, needs_confirmation
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1.0, 0)
  `);

  orderItems.forEach((it, idx) => {
    insertItem.run(crypto.randomUUID(), listId, idx, it.item_name, it.item_name, it.requested_qty, it.unit);
  });

  const list = db.prepare('SELECT * FROM shopping_lists WHERE id = ?').get(listId);
  const items = db.prepare('SELECT * FROM list_items WHERE list_id = ? ORDER BY sort_order ASC').all(listId);
  res.status(201).json({ list: { ...(list as object), items }, previous_store_id: order.store_id });
});

// Digital PDF invoice
router.get('/:id/invoice.pdf', requireAuth, (req, res) => {
  const db = getDb();
  const order = hydrateOrder(db, String(req.params.id)) as
    | {
        id: string;
        order_number: string;
        created_at: string;
        customer_id: string;
        store_owner_id: string;
        store_name: string;
        store_address: string;
        store_phone: string;
        customer_name: string;
        customer_phone: string;
        fulfillment_type: string;
        delivery_address: string | null;
        payment_method: string | null;
        payment_status: string;
        subtotal: number;
        tax_amount: number;
        delivery_fee: number;
        final_total: number;
        previous_udhaar?: number;
        total_with_udhaar?: number;
        items: Array<{
          item_name: string;
          confirmed_qty: number;
          unit: string;
          unit_price: number;
          line_total: number;
          status: string;
        }>;
      }
    | null;

  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  if (req.user!.role !== 'admin' && order.customer_id !== req.user!.id && order.store_owner_id !== req.user!.id) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const pdfBuffer = generateInvoicePdf({
    orderNumber: order.order_number,
    createdAt: order.created_at,
    storeName: order.store_name,
    storeAddress: order.store_address,
    storePhone: order.store_phone,
    customerName: order.customer_name,
    customerPhone: order.customer_phone,
    fulfillmentType: order.fulfillment_type,
    deliveryAddress: order.delivery_address,
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    items: order.items.map((it) => ({
      name: it.item_name,
      qty: it.confirmed_qty,
      unit: it.unit,
      unitPrice: it.unit_price,
      lineTotal: it.line_total,
      status: it.status,
    })),
    subtotal: order.subtotal,
    taxAmount: order.tax_amount,
    deliveryFee: order.delivery_fee,
    finalTotal: order.final_total,
    previousUdhaar: Number(order.previous_udhaar || 0),
    totalWithUdhaar: Number(order.total_with_udhaar || order.final_total + (order.previous_udhaar || 0)),
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${order.order_number}-invoice.pdf"`);
  res.send(pdfBuffer);
});

export default router;
