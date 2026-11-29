import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createUpiPaymentIntent, verifySandboxUpiSignature } from '../services/payments.js';
import { broadcastToStore, broadcastToUser } from '../services/realtime.js';
import { sendNotification } from '../services/notifications.js';

const router = Router();
router.use(requireAuth, requireRole('buyer'));

router.post('/upi/intent', requireAuth, async (req, res) => {
  const schema = z.object({
    order_id: z.string(),
    fulfillment_type: z.enum(['delivery', 'pickup']).optional(),
    delivery_address: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment intent payload' });
    return;
  }

  const db = getDb();
  const order = db
    .prepare('SELECT o.*, s.name AS store_name, s.delivery_fee AS store_delivery_fee FROM orders o JOIN stores s ON s.id = o.store_id WHERE o.id = ? AND o.customer_id = ?')
    .get(parsed.data.order_id, req.user!.id) as
    | {
        id: string;
        order_number: string;
        store_name: string;
        subtotal: number;
        tax_amount: number;
        store_delivery_fee: number;
        final_total: number;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  let amount = order.final_total;
  if (parsed.data.fulfillment_type) {
    const fee = parsed.data.fulfillment_type === 'delivery' ? order.store_delivery_fee : 0;
    amount = Number((order.subtotal + order.tax_amount + fee).toFixed(2));
    db.prepare('UPDATE orders SET fulfillment_type = ?, delivery_fee = ?, final_total = ?, delivery_address = COALESCE(?, delivery_address) WHERE id = ?').run(
      parsed.data.fulfillment_type,
      fee,
      amount,
      parsed.data.delivery_address || null,
      order.id
    );
  }

  const intent = await createUpiPaymentIntent(order.order_number, amount, order.store_name);
  const paymentId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO payments (id, order_id, customer_id, method, provider, provider_order_id, amount, status)
    VALUES (?, ?, ?, 'upi', ?, ?, ?, 'created')
  `).run(paymentId, order.id, req.user!.id, intent.provider, intent.provider_order_id, amount);

  res.json({ payment_id: paymentId, intent, amount });
});

router.post('/upi/verify', requireAuth, (req, res) => {
  const schema = z.object({
    payment_id: z.string(),
    provider_order_id: z.string(),
    provider_payment_id: z.string().default(`pay_upi_${crypto.randomBytes(4).toString('hex')}`),
    upi_vpa: z.string().default('customer@okaxis'),
    signature: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment verification payload' });
    return;
  }

  const isValid = verifySandboxUpiSignature(
    parsed.data.provider_order_id,
    parsed.data.provider_payment_id,
    parsed.data.signature
  );
  if (!isValid) {
    res.status(400).json({ error: 'Payment signature verification failed' });
    return;
  }

  const db = getDb();
  const payment = db
    .prepare('SELECT * FROM payments WHERE id = ? AND customer_id = ?')
    .get(parsed.data.payment_id, req.user!.id) as { id: string; order_id: string; amount: number } | undefined;

  if (!payment) {
    res.status(404).json({ error: 'Payment record not found' });
    return;
  }

  db.prepare(`
    UPDATE payments SET provider_payment_id = ?, upi_vpa = ?, status = 'captured', updated_at = datetime('now')
    WHERE id = ?
  `).run(parsed.data.provider_payment_id, parsed.data.upi_vpa, payment.id);

  db.prepare(
    "UPDATE orders SET payment_status = 'paid', payment_method = 'upi', updated_at = datetime('now') WHERE id = ?"
  ).run(payment.order_id);

  const order = db
    .prepare('SELECT o.*, s.owner_id AS store_owner_id FROM orders o JOIN stores s ON s.id = o.store_id WHERE o.id = ?')
    .get(payment.order_id) as { id: string; order_number: string; store_id: string; store_owner_id: string; customer_id: string };

  broadcastToStore(order.store_id, 'order:paid', { order_id: order.id, method: 'upi', amount: payment.amount });
  broadcastToUser(order.customer_id, 'order:paid', { order_id: order.id, method: 'upi', amount: payment.amount });

  sendNotification(db, {
    userId: order.store_owner_id,
    orderId: order.id,
    title: `UPI Payment Received (${order.order_number})`,
    body: `Customer paid ₹${payment.amount} via UPI (${parsed.data.upi_vpa}).`,
    channels: ['in_app', 'push'],
  });

  res.json({ ok: true, status: 'captured', order_id: order.id, provider_payment_id: parsed.data.provider_payment_id });
});

router.post('/offline', requireAuth, (req, res) => {
  const schema = z.object({
    order_id: z.string(),
    method: z.enum(['cod', 'pay_at_pickup']),
    fulfillment_type: z.enum(['delivery', 'pickup']).optional(),
    delivery_address: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid offline payment selection' });
    return;
  }

  const db = getDb();
  const order = db
    .prepare('SELECT o.*, s.owner_id AS store_owner_id, s.delivery_fee AS store_delivery_fee FROM orders o JOIN stores s ON s.id = o.store_id WHERE o.id = ? AND o.customer_id = ?')
    .get(parsed.data.order_id, req.user!.id) as
    | {
        id: string;
        order_number: string;
        store_id: string;
        store_owner_id: string;
        subtotal: number;
        tax_amount: number;
        store_delivery_fee: number;
        final_total: number;
      }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  const fulfillment = parsed.data.fulfillment_type || (parsed.data.method === 'pay_at_pickup' ? 'pickup' : 'delivery');
  const deliveryFee = fulfillment === 'delivery' ? order.store_delivery_fee : 0;
  const finalTotal = Number((order.subtotal + order.tax_amount + deliveryFee).toFixed(2));

  db.prepare(`
    UPDATE orders SET
      fulfillment_type = ?,
      delivery_fee = ?,
      final_total = ?,
      delivery_address = COALESCE(?, delivery_address),
      payment_method = ?,
      payment_status = 'cod_pending',
      updated_at = datetime('now')
    WHERE id = ?
  `).run(fulfillment, deliveryFee, finalTotal, parsed.data.delivery_address || null, parsed.data.method, order.id);

  const paymentId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO payments (id, order_id, customer_id, method, provider, amount, status)
    VALUES (?, ?, ?, ?, 'offline', ?, 'cod_scheduled')
  `).run(paymentId, order.id, req.user!.id, parsed.data.method, finalTotal);

  broadcastToStore(order.store_id, 'order:updated', { order_id: order.id, payment_method: parsed.data.method });
  sendNotification(db, {
    userId: order.store_owner_id,
    orderId: order.id,
    title: `Payment Method Confirmed (${order.order_number})`,
    body: `Customer chose ${parsed.data.method === 'cod' ? 'Cash on Delivery' : 'Pay at Pickup'} (₹${finalTotal}).`,
    channels: ['in_app', 'push'],
  });

  res.json({ ok: true, payment_id: paymentId, method: parsed.data.method, final_total: finalTotal });
});

export default router;
