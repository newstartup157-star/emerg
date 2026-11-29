import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { generateSupplierReceiptPdf } from '../services/pdf.js';

const router = Router();

router.get('/my', requireAuth, requireRole('buyer'), (req, res) => {
  const db = getDb();
  const customerId = req.user!.id;

  const accounts = db
    .prepare(`
      SELECT cu.*, s.name AS store_name, s.address AS store_address, s.phone AS store_phone
      FROM customer_udhaar cu
      JOIN stores s ON s.id = cu.store_id
      WHERE cu.customer_id = ?
      ORDER BY cu.balance DESC, cu.updated_at DESC
    `)
    .all(customerId) as Array<{
    id: string;
    store_id: string;
    customer_id: string;
    balance: number;
    credit_limit: number;
    status: string;
    notes: string | null;
    store_name: string;
    store_address: string;
    store_phone: string;
    updated_at: string;
  }>;

  const enriched = accounts.map((acc) => {
    const transactions = db
      .prepare(`
        SELECT * FROM udhaar_transactions
        WHERE store_id = ? AND party_type = 'customer' AND party_id = ?
        ORDER BY created_at DESC LIMIT 15
      `)
      .all(acc.store_id, customerId);
    return { ...acc, transactions };
  });

  const totalUdhaarAcrossStores = accounts.reduce((sum, a) => sum + Number(a.balance), 0);

  res.json({
    customer_id: customerId,
    customer_name: req.user!.name,
    customer_phone: req.user!.phone,
    total_udhaar: Number(totalUdhaarAcrossStores.toFixed(2)),
    accounts: enriched,
  });
});

router.get('/stores/:storeId/customers', requireAuth, (req, res) => {
  const db = getDb();
  const storeId = String(req.params.storeId);

  const store = db.prepare('SELECT owner_id FROM stores WHERE id = ?').get(storeId) as
    | { owner_id: string }
    | undefined;

  if (!store) {
    res.status(404).json({ error: 'Store not found' });
    return;
  }
  if (req.user!.role !== 'admin' && store.owner_id !== req.user!.id) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const customers = db
    .prepare(`
      SELECT cu.*, u.name AS customer_name, u.phone AS customer_phone, u.email AS customer_email,
             (SELECT COUNT(*) FROM orders o WHERE o.store_id = cu.store_id AND o.customer_id = cu.customer_id) AS total_orders
      FROM customer_udhaar cu
      JOIN users u ON u.id = cu.customer_id
      WHERE cu.store_id = ?
      ORDER BY cu.balance DESC, cu.updated_at DESC
    `)
    .all(storeId);

  res.json({ customers });
});

router.get('/stores/:storeId/customers/:customerId', requireAuth, (req, res) => {
  const db = getDb();
  const storeId = String(req.params.storeId);
  const customerId = String(req.params.customerId);

  const store = db.prepare('SELECT owner_id, name FROM stores WHERE id = ?').get(storeId) as
    | { owner_id: string; name: string }
    | undefined;

  if (!store) {
    res.status(404).json({ error: 'Store not found' });
    return;
  }
  if (req.user!.role !== 'admin' && store.owner_id !== req.user!.id && req.user!.id !== customerId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  let ledger = db
    .prepare(`
      SELECT cu.*, u.name AS customer_name, u.phone AS customer_phone
      FROM customer_udhaar cu
      JOIN users u ON u.id = cu.customer_id
      WHERE cu.store_id = ? AND cu.customer_id = ?
    `)
    .get(storeId, customerId) as Record<string, unknown> | undefined;

  if (!ledger) {
    const user = db.prepare('SELECT id, name, phone FROM users WHERE id = ?').get(customerId) as
      | { id: string; name: string; phone: string }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'Customer not found' });
      return;
    }
    ledger = {
      id: crypto.randomUUID(),
      store_id: storeId,
      customer_id: customerId,
      balance: 0,
      credit_limit: 5000,
      status: 'active',
      notes: null,
      customer_name: user.name,
      customer_phone: user.phone,
    };
  }

  const transactions = db
    .prepare(`
      SELECT t.*, o.order_number
      FROM udhaar_transactions t
      LEFT JOIN orders o ON o.id = t.order_id
      WHERE t.store_id = ? AND t.party_type = 'customer' AND t.party_id = ?
      ORDER BY t.created_at DESC LIMIT 50
    `)
    .all(storeId, customerId);

  res.json({ ledger, store_name: store.name, transactions });
});

router.post('/stores/:storeId/customers/:customerId/transactions', requireAuth, (req, res) => {
  const db = getDb();
  const storeId = String(req.params.storeId);
  const customerId = String(req.params.customerId);

  const store = db.prepare('SELECT owner_id FROM stores WHERE id = ?').get(storeId) as
    | { owner_id: string }
    | undefined;

  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const schema = z.object({
    type: z.enum(['credit_added', 'payment_settled']),
    amount: z.number().positive(),
    order_id: z.string().optional(),
    notes: z.string().max(300).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payload', details: parsed.error.flatten() });
    return;
  }

  const { type, amount, order_id, notes } = parsed.data;
  let record = db
    .prepare('SELECT * FROM customer_udhaar WHERE store_id = ? AND customer_id = ?')
    .get(storeId, customerId) as { id: string; balance: number } | undefined;

  if (!record) {
    const newId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO customer_udhaar (id, store_id, customer_id, balance, credit_limit, status)
      VALUES (?, ?, ?, 0.0, 5000.0, 'active')
    `).run(newId, storeId, customerId);
    record = { id: newId, balance: 0.0 };
  }

  const balanceBefore = Number(record.balance || 0);
  const balanceAfter =
    type === 'credit_added'
      ? Number((balanceBefore + amount).toFixed(2))
      : Number(Math.max(0, balanceBefore - amount).toFixed(2));

  db.prepare(`UPDATE customer_udhaar SET balance = ?, updated_at = datetime('now') WHERE id = ?`).run(
    balanceAfter,
    record.id
  );

  const txId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO udhaar_transactions (
      id, store_id, party_type, party_id, order_id, type,
      amount, balance_before, balance_after, notes, created_by
    ) VALUES (?, ?, 'customer', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    txId,
    storeId,
    customerId,
    order_id || null,
    type,
    amount,
    balanceBefore,
    balanceAfter,
    notes || (type === 'credit_added' ? 'Udhaar credit given' : 'Udhaar payment received'),
    req.user!.id
  );

  res.json({ ok: true, transaction_id: txId, previous_balance: balanceBefore, amount, new_balance: balanceAfter, type });
});

router.get('/stores/:storeId/suppliers', requireAuth, (req, res) => {
  const db = getDb();
  const storeId = String(req.params.storeId);

  const store = db.prepare('SELECT owner_id FROM stores WHERE id = ?').get(storeId) as
    | { owner_id: string }
    | undefined;

  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const suppliers = db
    .prepare(`
      SELECT s.*,
             (SELECT COUNT(*) FROM supplier_receipts sr WHERE sr.supplier_id = s.id) AS total_deliveries
      FROM suppliers s
      WHERE s.store_id = ?
      ORDER BY s.balance DESC, s.name ASC
    `)
    .all(storeId);

  res.json({ suppliers });
});

router.post('/stores/:storeId/suppliers', requireAuth, (req, res) => {
  const db = getDb();
  const storeId = String(req.params.storeId);

  const store = db.prepare('SELECT owner_id FROM stores WHERE id = ?').get(storeId) as
    | { owner_id: string }
    | undefined;

  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const schema = z.object({
    supplier_code: z.string().min(2).max(20).optional(),
    name: z.string().min(2).max(100),
    phone: z.string().min(8).max(15),
    contact_person: z.string().max(80).optional(),
    category: z.string().max(80).default('General Supplies'),
    opening_balance: z.number().min(0).default(0),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid supplier payload', details: parsed.error.flatten() });
    return;
  }

  const supplierCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM suppliers WHERE store_id = ?').get(storeId) as { cnt: number }
  ).cnt;

  const supplierCode = parsed.data.supplier_code || `SUP-${String(101 + supplierCount)}`;
  const supplierId = crypto.randomUUID();

  db.prepare(`
    INSERT INTO suppliers (id, store_id, supplier_code, name, phone, contact_person, category, balance)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    supplierId,
    storeId,
    supplierCode,
    parsed.data.name,
    parsed.data.phone,
    parsed.data.contact_person || null,
    parsed.data.category,
    parsed.data.opening_balance
  );

  if (parsed.data.opening_balance > 0) {
    db.prepare(`
      INSERT INTO udhaar_transactions (
        id, store_id, party_type, party_id, type, amount,
        balance_before, balance_after, notes, created_by
      ) VALUES (?, ?, 'supplier', ?, 'supply_received', ?, 0, ?, 'Opening Udhaar balance', ?)
    `).run(
      crypto.randomUUID(),
      storeId,
      supplierId,
      parsed.data.opening_balance,
      parsed.data.opening_balance,
      req.user!.id
    );
  }

  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplierId);
  res.status(201).json({ ok: true, supplier });
});

router.get('/stores/:storeId/suppliers/:supplierId', requireAuth, (req, res) => {
  const db = getDb();
  const storeId = String(req.params.storeId);
  const supplierId = String(req.params.supplierId);

  const store = db.prepare('SELECT owner_id FROM stores WHERE id = ?').get(storeId) as
    | { owner_id: string }
    | undefined;

  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND store_id = ?').get(supplierId, storeId);
  if (!supplier) {
    res.status(404).json({ error: 'Supplier not found' });
    return;
  }

  const receipts = db
    .prepare('SELECT * FROM supplier_receipts WHERE supplier_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(supplierId);

  const transactions = db
    .prepare(`
      SELECT * FROM udhaar_transactions
      WHERE store_id = ? AND party_type = 'supplier' AND party_id = ?
      ORDER BY created_at DESC LIMIT 50
    `)
    .all(storeId, supplierId);

  res.json({ supplier, receipts, transactions });
});

router.post('/stores/:storeId/suppliers/:supplierId/supplies', requireAuth, (req, res) => {
  const db = getDb();
  const storeId = String(req.params.storeId);
  const supplierId = String(req.params.supplierId);

  const store = db.prepare('SELECT owner_id, name, address, phone FROM stores WHERE id = ?').get(storeId) as
    | { owner_id: string; name: string; address: string; phone: string }
    | undefined;

  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND store_id = ?').get(supplierId, storeId) as
    | { id: string; supplier_code: string; name: string; phone: string; balance: number }
    | undefined;

  if (!supplier) {
    res.status(404).json({ error: 'Supplier not found' });
    return;
  }

  const schema = z.object({
    items: z
      .array(
        z.object({
          name: z.string().min(1),
          qty: z.number().positive(),
          unit: z.string().default('piece'),
          rate: z.number().min(0),
          line_total: z.number().min(0).optional(),
        })
      )
      .optional()
      .default([]),
    supply_amount: z.number().min(0).optional(),
    paid_amount: z.number().min(0).default(0),
    payment_method: z.enum(['unpaid', 'cash', 'upi', 'bank_transfer', 'partial']).default('unpaid'),
    notes: z.string().max(300).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid supply payload', details: parsed.error.flatten() });
    return;
  }

  const { paid_amount, payment_method, notes } = parsed.data;
  let calculatedSupply = 0;
  const items = parsed.data.items.map((it) => {
    const total = it.line_total !== undefined ? it.line_total : Number((it.qty * it.rate).toFixed(2));
    calculatedSupply += total;
    return { ...it, line_total: total };
  });

  const supplyAmount =
    parsed.data.supply_amount !== undefined ? parsed.data.supply_amount : Number(calculatedSupply.toFixed(2));
  const previousUdhaar = Number((supplier.balance || 0).toFixed(2));
  const totalDue = Number((supplyAmount + previousUdhaar).toFixed(2));
  const newUdhaarBalance = Number(Math.max(0, totalDue - paid_amount).toFixed(2));

  const receiptId = crypto.randomUUID();
  const receiptNumber = `SUP-REC-${new Date().getFullYear().toString().slice(-2)}${String(Math.floor(1000 + Math.random() * 9000))}`;

  db.prepare(`
    INSERT INTO supplier_receipts (
      id, receipt_number, store_id, supplier_id, items_json,
      supply_amount, previous_udhaar, total_due, paid_amount,
      new_udhaar_balance, payment_method, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    receiptId,
    receiptNumber,
    storeId,
    supplierId,
    JSON.stringify(items),
    supplyAmount,
    previousUdhaar,
    totalDue,
    paid_amount,
    newUdhaarBalance,
    payment_method,
    notes || null
  );

  db.prepare(`UPDATE suppliers SET balance = ?, updated_at = datetime('now') WHERE id = ?`).run(
    newUdhaarBalance,
    supplierId
  );

  db.prepare(`
    INSERT INTO udhaar_transactions (
      id, store_id, party_type, party_id, type, amount,
      balance_before, balance_after, notes, created_by
    ) VALUES (?, ?, 'supplier', ?, 'supply_received', ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    storeId,
    supplierId,
    supplyAmount,
    previousUdhaar,
    newUdhaarBalance,
    `Delivered supplies (Receipt #${receiptNumber})` + (notes ? ` - ${notes}` : ''),
    req.user!.id
  );

  res.status(201).json({
    ok: true,
    receipt: {
      id: receiptId,
      receipt_number: receiptNumber,
      created_at: new Date().toISOString(),
      store_id: storeId,
      store_name: store.name,
      store_phone: store.phone,
      supplier_id: supplierId,
      supplier_code: supplier.supplier_code,
      supplier_name: supplier.name,
      supplier_phone: supplier.phone,
      items,
      supply_amount: supplyAmount,
      previous_udhaar: previousUdhaar,
      total_due: totalDue,
      paid_amount,
      new_udhaar_balance: newUdhaarBalance,
      payment_method,
      notes: notes || null,
      udhaar_notice: `Note: Added money includes ₹${previousUdhaar.toFixed(2)} of Udhaar money left from previous supplies.`,
    },
  });
});

router.post('/stores/:storeId/suppliers/:supplierId/payments', requireAuth, (req, res) => {
  const db = getDb();
  const storeId = String(req.params.storeId);
  const supplierId = String(req.params.supplierId);

  const store = db.prepare('SELECT owner_id FROM stores WHERE id = ?').get(storeId) as
    | { owner_id: string }
    | undefined;

  if (!store || (req.user!.role !== 'admin' && store.owner_id !== req.user!.id)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ? AND store_id = ?').get(supplierId, storeId) as
    | { id: string; balance: number; name: string }
    | undefined;

  if (!supplier) {
    res.status(404).json({ error: 'Supplier not found' });
    return;
  }

  const schema = z.object({
    amount: z.number().positive(),
    payment_method: z.string().default('cash'),
    notes: z.string().max(300).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment payload' });
    return;
  }

  const { amount, payment_method, notes } = parsed.data;
  const balanceBefore = Number(supplier.balance || 0);
  const balanceAfter = Number(Math.max(0, balanceBefore - amount).toFixed(2));

  db.prepare(`UPDATE suppliers SET balance = ?, updated_at = datetime('now') WHERE id = ?`).run(
    balanceAfter,
    supplierId
  );

  const txId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO udhaar_transactions (
      id, store_id, party_type, party_id, type, amount,
      balance_before, balance_after, notes, created_by
    ) VALUES (?, ?, 'supplier', ?, 'payment_settled', ?, ?, ?, ?, ?)
  `).run(
    txId,
    storeId,
    supplierId,
    amount,
    balanceBefore,
    balanceAfter,
    notes || `Payment made via ${payment_method}`,
    req.user!.id
  );

  res.json({
    ok: true,
    transaction_id: txId,
    supplier_name: supplier.name,
    amount_paid: amount,
    previous_balance: balanceBefore,
    remaining_balance: balanceAfter,
  });
});

router.get('/supplier-receipts/:receiptId/pdf', requireAuth, (req, res) => {
  const db = getDb();
  const receiptId = String(req.params.receiptId);
  const receipt = db
    .prepare(`
      SELECT sr.*, s.name AS store_name, s.address AS store_address, s.phone AS store_phone,
             sup.name AS supplier_name, sup.phone AS supplier_phone, sup.supplier_code
      FROM supplier_receipts sr
      JOIN stores s ON s.id = sr.store_id
      JOIN suppliers sup ON sup.id = sr.supplier_id
      WHERE sr.id = ?
    `)
    .get(receiptId) as
    | {
        id: string;
        receipt_number: string;
        created_at: string;
        store_name: string;
        store_address: string;
        store_phone: string;
        supplier_name: string;
        supplier_phone: string;
        supplier_code: string;
        items_json: string;
        supply_amount: number;
        previous_udhaar: number;
        total_due: number;
        paid_amount: number;
        new_udhaar_balance: number;
        payment_method: string;
        notes: string | null;
      }
    | undefined;

  if (!receipt) {
    res.status(404).json({ error: 'Receipt not found' });
    return;
  }

  let items: Array<{ name: string; qty: number; unit: string; rate: number; line_total: number }> = [];
  try {
    items = JSON.parse(receipt.items_json || '[]');
  } catch {
    items = [];
  }

  const pdfBuffer = generateSupplierReceiptPdf({
    receiptNumber: receipt.receipt_number,
    createdAt: receipt.created_at,
    storeName: receipt.store_name,
    storeAddress: receipt.store_address,
    storePhone: receipt.store_phone,
    supplierName: receipt.supplier_name,
    supplierCode: receipt.supplier_code,
    supplierPhone: receipt.supplier_phone,
    items,
    supplyAmount: receipt.supply_amount,
    previousUdhaar: receipt.previous_udhaar,
    totalDue: receipt.total_due,
    paidAmount: receipt.paid_amount,
    newBalance: receipt.new_udhaar_balance,
    paymentMethod: receipt.payment_method,
    notes: receipt.notes,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${receipt.receipt_number}-supplier-receipt.pdf"`);
  res.send(pdfBuffer);
});

export default router;
