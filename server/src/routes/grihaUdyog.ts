import { Router, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import type { SQLInputValue } from 'node:sqlite';
import { getDb } from '../db/client.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';

export const router = Router();

// 1. Get all Griha Udyog Makers with their products
router.get('/makers', (_req, res) => {
  try {
    const db = getDb();
    const makers = db.prepare(`
      SELECT * FROM griha_udyog_makers
      ORDER BY rating DESC, total_orders DESC
    `).all() as Array<Record<string, unknown>>;

    const listings = db.prepare(`
      SELECT * FROM papad_listings
      WHERE is_available = 1
      ORDER BY title ASC
    `).all() as Array<Record<string, unknown>>;

    // Map listings to makers
    const listingsByMaker: Record<string, typeof listings> = {};
    for (const item of listings) {
      const mId = String(item.maker_id);
      if (!listingsByMaker[mId]) listingsByMaker[mId] = [];
      listingsByMaker[mId].push(item);
    }

    const result = makers.map((m) => ({
      ...m,
      listings: listingsByMaker[String(m.id)] || [],
    }));

    res.json({ ok: true, makers: result });
  } catch (err) {
    console.error('Error fetching Griha Udyog makers:', err);
    res.status(500).json({ error: 'Failed to load Griha Udyog makers' });
  }
});

// 2. Get all Papad Listings with Maker Information
router.get('/listings', (req, res) => {
  try {
    const db = getDb();
    const { variety, search } = req.query;

    let query = `
      SELECT l.*, 
             m.name AS maker_name, 
             m.contact_person AS maker_contact, 
             m.phone AS maker_phone, 
             m.address AS maker_address, 
             m.locality AS maker_locality, 
             m.story AS maker_story, 
             m.rating AS maker_rating, 
             m.total_orders AS maker_orders, 
             m.avatar_emoji AS maker_emoji
      FROM papad_listings l
      JOIN griha_udyog_makers m ON l.maker_id = m.id
      WHERE l.is_available = 1
    `;
    const params: SQLInputValue[] = [];

    if (variety && variety !== 'all') {
      query += ` AND l.variety = ?`;
      params.push(String(variety));
    }

    if (search && String(search).trim()) {
      query += ` AND (l.title LIKE ? OR l.description LIKE ? OR l.ingredients LIKE ?)`;
      const term = `%${String(search).trim()}%`;
      params.push(term, term, term);
    }

    query += ` ORDER BY l.retail_price ASC`;

    const listings = db.prepare(query).all(...params);
    res.json({ ok: true, listings });
  } catch (err) {
    console.error('Error fetching papad listings:', err);
    res.status(500).json({ error: 'Failed to load papad listings' });
  }
});

// 3. Place an order directly to a Maker (Buyer retail OR Shopkeeper wholesale)
router.post('/orders', optionalAuth, (req: Request, res: Response) => {
  try {
    const db = getDb();
    const {
      listing_id,
      order_type, // 'buyer_retail' | 'shopkeeper_wholesale'
      quantity,
      store_id, // provided if shopkeeper ordering wholesale
      customer_name,
      customer_phone,
      delivery_address,
      payment_method, // 'cod' | 'upi' | 'credit_khata'
      notes,
    } = req.body;

    if (!listing_id || !quantity || Number(quantity) <= 0) {
      return res.status(400).json({ error: 'Invalid listing or quantity' });
    }

    const listing = db.prepare(`
      SELECT l.*, m.name AS maker_name, m.phone AS maker_phone 
      FROM papad_listings l
      JOIN griha_udyog_makers m ON l.maker_id = m.id
      WHERE l.id = ?
    `).get(listing_id) as Record<string, unknown> | undefined;

    if (!listing) {
      return res.status(404).json({ error: 'Papad listing not found' });
    }

    const isWholesale = order_type === 'shopkeeper_wholesale';
    const minWholesale = Number(listing.min_wholesale_qty) || 10;
    const qty = Number(quantity);

    if (isWholesale && qty < minWholesale) {
      return res.status(400).json({
        error: `Wholesale order requires minimum ${minWholesale} packets for bulk pricing.`,
      });
    }

    const unitPrice = isWholesale ? Number(listing.wholesale_price) : Number(listing.retail_price);
    const totalAmount = unitPrice * qty;
    const orderId = crypto.randomUUID();
    const orderNum = `PAPAD-${Date.now().toString().slice(-6)}`;
    const userId = req.user?.id || null;
    const resolvedCustName = customer_name || req.user?.name || 'Customer';
    const resolvedCustPhone = customer_phone || req.user?.phone || '9999999999';
    const resolvedAddress = delivery_address || 'Lajpat Nagar, New Delhi';
    const payMethod = payment_method || (isWholesale ? 'credit_khata' : 'cod');

    db.exec('BEGIN TRANSACTION');
    try {
      db.prepare(`
        INSERT INTO papad_orders (
          id, order_number, order_type, maker_id, listing_id, buyer_id, store_id,
          customer_name, customer_phone, delivery_address, quantity, unit_price,
          total_amount, payment_method, payment_status, order_status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?)
      `).run(
        orderId,
        orderNum,
        isWholesale ? 'shopkeeper_wholesale' : 'buyer_retail',
        String(listing.maker_id),
        listing_id,
        userId,
        store_id || null,
        resolvedCustName,
        resolvedCustPhone,
        resolvedAddress,
        qty,
        unitPrice,
        totalAmount,
        payMethod,
        payMethod === 'upi' ? 'paid' : 'pending',
        notes || (isWholesale ? 'Direct Shopkeeper Bulk Procurement' : 'Direct Home Delivery')
      );

      // Update maker stats (orders + earnings)
      db.prepare(`
        UPDATE griha_udyog_makers
        SET total_orders = total_orders + 1,
            total_earnings = total_earnings + ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(totalAmount, String(listing.maker_id));

      // Reduce inventory if stock is tracked
      db.prepare(`
        UPDATE papad_listings
        SET stock_qty = MAX(0, stock_qty - ?)
        WHERE id = ?
      `).run(qty, listing_id);

      // If shopkeeper wholesale and linked to a store:
      // 1. Auto-create or link supplier in suppliers table so it shows on Udhaar Khata
      // 2. Optionally add to store inventory so shopkeeper can sell it
      if (isWholesale && store_id) {
        try {
          const supplierCode = `GRIHA-${String(listing.maker_id).slice(0, 6).toUpperCase()}`;
          const existingSup = db.prepare(`
            SELECT id, balance FROM suppliers WHERE store_id = ? AND supplier_code = ?
          `).get(store_id, supplierCode) as { id: string; balance: number } | undefined;

          let supId: string;
          if (!existingSup) {
            supId = crypto.randomUUID();
            db.prepare(`
              INSERT INTO suppliers (id, store_id, supplier_code, name, phone, contact_person, category, balance)
              VALUES (?, ?, ?, ?, ?, ?, 'Griha Udyog (Home Papad Makers)', ?)
            `).run(
              supId,
              store_id,
              supplierCode,
              String(listing.maker_name),
              String(listing.maker_phone),
              String(listing.maker_name),
              payMethod === 'credit_khata' ? totalAmount : 0
            );
          } else {
            supId = existingSup.id;
            if (payMethod === 'credit_khata') {
              db.prepare(`
                UPDATE suppliers
                SET balance = balance + ?, updated_at = datetime('now')
                WHERE id = ?
              `).run(totalAmount, supId);
            }
          }

          if (payMethod === 'credit_khata') {
            const currentBal = existingSup ? Number(existingSup.balance) : 0;
            db.prepare(`
              INSERT INTO udhaar_transactions (
                id, store_id, party_type, party_id, type, amount, balance_before, balance_after, notes
              ) VALUES (?, ?, 'supplier', ?, 'supply_received', ?, ?, ?, ?)
            `).run(
              crypto.randomUUID(),
              store_id,
              supId,
              totalAmount,
              currentBal,
              currentBal + totalAmount,
              `Procured ${qty} pkts ${String(listing.title)} directly from ${String(listing.maker_name)}`
            );
          }
        } catch (supErr) {
          console.warn('Note: could not auto-link supplier udhaar record:', supErr);
        }
      }

      db.exec('COMMIT');

      const savedOrder = db.prepare('SELECT * FROM papad_orders WHERE id = ?').get(orderId);
      res.json({
        ok: true,
        message: isWholesale
          ? `Bulk order of ${qty} packets successfully placed with ${String(listing.maker_name)}! Stock arrives directly from home maker.`
          : `Order placed successfully! ${String(listing.maker_name)} will prepare and deliver your fresh handmade papads.`,
        order: savedOrder,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } catch (err) {
    console.error('Error placing papad order:', err);
    res.status(500).json({ error: (err as Error).message || 'Failed to place order' });
  }
});

// 4. Get order history for current user or store
router.get('/orders', optionalAuth, (req: Request, res: Response) => {
  try {
    const db = getDb();
    const userId = req.user?.id;
    const storeId = req.query.store_id as string | undefined;

    let orders;
    if (storeId) {
      orders = db.prepare(`
        SELECT o.*, l.title AS listing_title, l.variety, l.pack_weight_g, m.name AS maker_name, m.phone AS maker_phone
        FROM papad_orders o
        JOIN papad_listings l ON o.listing_id = l.id
        JOIN griha_udyog_makers m ON o.maker_id = m.id
        WHERE o.store_id = ?
        ORDER BY o.created_at DESC
      `).all(storeId);
    } else {
      orders = db.prepare(`
        SELECT o.*, l.title AS listing_title, l.variety, l.pack_weight_g, m.name AS maker_name, m.phone AS maker_phone
        FROM papad_orders o
        JOIN papad_listings l ON o.listing_id = l.id
        JOIN griha_udyog_makers m ON o.maker_id = m.id
        WHERE o.buyer_id = ? OR o.customer_phone = ?
        ORDER BY o.created_at DESC
      `).all(userId || '', req.user?.phone || '');
    }

    res.json({ ok: true, orders });
  } catch (err) {
    console.error('Error fetching papad orders:', err);
    res.status(500).json({ error: 'Failed to fetch papad orders' });
  }
});

// 5. Register a new Griha Udyog Maker (Homemaker onboarding)
router.post('/makers', optionalAuth, (req: Request, res: Response) => {
  try {
    const db = getDb();
    const {
      name,
      contact_person,
      phone,
      address,
      locality,
      story,
      years_active,
      avatar_emoji,
    } = req.body;

    if (!name || !phone || !address) {
      return res.status(400).json({ error: 'Name, phone, and address are required' });
    }

    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO griha_udyog_makers (
        id, name, contact_person, phone, address, locality, story, years_active, avatar_emoji
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      name,
      contact_person || name,
      phone,
      address,
      locality || 'Lajpat Nagar',
      story || 'Home-based woman maker rolling authentic traditional papads to sustain her family.',
      Number(years_active) || 1,
      avatar_emoji || '👵'
    );

    const created = db.prepare('SELECT * FROM griha_udyog_makers WHERE id = ?').get(id);
    res.json({ ok: true, maker: created, message: 'Griha Udyog maker registered successfully!' });
  } catch (err) {
    console.error('Error registering maker:', err);
    res.status(500).json({ error: 'Failed to register Griha Udyog maker' });
  }
});

// 6. Add a new listing for a maker
router.post('/listings', optionalAuth, (req: Request, res: Response) => {
  try {
    const db = getDb();
    const {
      maker_id,
      title,
      variety,
      description,
      ingredients,
      pack_weight_g,
      retail_price,
      wholesale_price,
      min_wholesale_qty,
      stock_qty,
      badge,
    } = req.body;

    if (!maker_id || !title || !retail_price) {
      return res.status(400).json({ error: 'Maker, title, and retail price are required' });
    }

    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO papad_listings (
        id, maker_id, title, variety, description, ingredients, pack_weight_g,
        retail_price, wholesale_price, min_wholesale_qty, stock_qty, badge
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      maker_id,
      title,
      variety || 'moong',
      description || 'Fresh sun-dried traditional handmade papad.',
      ingredients || 'Moong Dal, Hing, Kali Mirch, Salt, Edible Oil',
      Number(pack_weight_g) || 200,
      Number(retail_price),
      Number(wholesale_price) || Math.round(Number(retail_price) * 0.7),
      Number(min_wholesale_qty) || 20,
      Number(stock_qty) || 100,
      badge || '100% Homemade · Sun-Dried'
    );

    const created = db.prepare('SELECT * FROM papad_listings WHERE id = ?').get(id);
    res.json({ ok: true, listing: created, message: 'Papad listing created successfully!' });
  } catch (err) {
    console.error('Error creating listing:', err);
    res.status(500).json({ error: 'Failed to create listing' });
  }
});

export default router;
