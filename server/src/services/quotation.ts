import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { matchItemAgainstStoreInventory, type AlternativeSuggestion } from './matching.js';

export interface ListItemRow {
  id: string;
  list_id: string;
  sort_order: number;
  raw_text: string;
  product_name_normalized: string;
  quantity: number;
  unit: string;
  brand_preference: string | null;
  confidence: number;
  needs_confirmation: number;
}

export interface StoreRow {
  id: string;
  owner_id: string;
  name: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  opening_hours: string;
  is_open: number;
  delivery_available: number;
  pickup_available: number;
  delivery_radius_km: number;
  delivery_fee: number;
  min_order_amount: number;
  languages_json: string;
  rating: number;
  total_ratings: number;
  approval_status: string;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export interface StoreQuotationView {
  quotation_id: string;
  store: StoreRow & { distance_km?: number };
  subtotal: number;
  tax_amount: number;
  delivery_fee: number;
  estimated_total: number;
  available_count: number;
  partial_count: number;
  unavailable_count: number;
  items: Array<{
    id: string;
    list_item_id: string;
    inventory_id: string | null;
    requested_name: string;
    requested_qty: number;
    requested_unit: string;
    matched_name: string | null;
    match_status: 'available' | 'partial' | 'unavailable';
    match_score: number;
    fulfilled_qty: number;
    unit_price: number;
    line_total: number;
    alternatives: AlternativeSuggestion[];
  }>;
}

export function generateQuotationsForStores(
  db: DatabaseSync,
  customerId: string,
  listId: string,
  storeIds: string[],
  customerLat?: number,
  customerLng?: number
): StoreQuotationView[] {
  const listItems = db
    .prepare('SELECT * FROM list_items WHERE list_id = ? ORDER BY sort_order ASC')
    .all(listId) as unknown as ListItemRow[];

  if (listItems.length === 0) {
    throw new Error('Shopping list has no items to quote.');
  }

  const results: StoreQuotationView[] = [];

  for (const storeId of storeIds) {
    const store = db
      .prepare("SELECT * FROM stores WHERE id = ? AND approval_status = 'approved'")
      .get(storeId) as unknown as StoreRow | undefined;

    if (!store) continue;

    const quotationId = crypto.randomUUID();
    let subtotal = 0;
    let availableCount = 0;
    let partialCount = 0;
    let unavailableCount = 0;
    const itemViews: StoreQuotationView['items'] = [];

    // Insert parent quotation row first so quotation_items FK constraint is satisfied
    db.prepare(`
      INSERT INTO quotations (
        id, list_id, store_id, customer_id, subtotal, tax_amount, delivery_fee,
        estimated_total, available_count, partial_count, unavailable_count
      ) VALUES (?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0)
    `).run(quotationId, listId, storeId, customerId);

    const insertQItem = db.prepare(`
      INSERT INTO quotation_items (
        id, quotation_id, list_item_id, inventory_id, requested_name, requested_qty,
        requested_unit, matched_name, match_status, match_score, fulfilled_qty,
        unit_price, line_total, alternatives_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertDemand = db.prepare(`
      INSERT INTO demand_events (id, store_id, product_name_normalized, was_out_of_stock, quantity)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const item of listItems) {
      const match = matchItemAgainstStoreInventory(
        db,
        storeId,
        item.product_name_normalized,
        item.quantity,
        item.unit,
        item.brand_preference
      );

      if (match.match_status === 'available') availableCount++;
      else if (match.match_status === 'partial') partialCount++;
      else unavailableCount++;

      subtotal += match.line_total;

      insertDemand.run(
        crypto.randomUUID(),
        storeId,
        item.product_name_normalized,
        match.match_status === 'unavailable' ? 1 : 0,
        item.quantity
      );

      const qItemId = crypto.randomUUID();
      insertQItem.run(
        qItemId,
        quotationId,
        item.id,
        match.inventory?.id || null,
        item.product_name_normalized,
        item.quantity,
        item.unit,
        match.inventory?.sku_name || null,
        match.match_status,
        match.match_score,
        match.fulfilled_qty,
        match.unit_price,
        match.line_total,
        JSON.stringify(match.alternatives)
      );

      itemViews.push({
        id: qItemId,
        list_item_id: item.id,
        inventory_id: match.inventory?.id || null,
        requested_name: item.product_name_normalized,
        requested_qty: item.quantity,
        requested_unit: item.unit,
        matched_name: match.inventory?.sku_name || null,
        match_status: match.match_status,
        match_score: match.match_score,
        fulfilled_qty: match.fulfilled_qty,
        unit_price: match.unit_price,
        line_total: match.line_total,
        alternatives: match.alternatives,
      });
    }

    subtotal = Number(subtotal.toFixed(2));
    // Blended GST ~2.5% on packaged staples (fresh produce & unpackaged staples are 0%)
    const taxAmount = Number((subtotal * 0.025).toFixed(2));
    const deliveryFee = store.delivery_available ? store.delivery_fee : 0;
    const estimatedTotal = Number((subtotal + taxAmount + deliveryFee).toFixed(2));

    db.prepare(`
      UPDATE quotations SET
        subtotal = ?,
        tax_amount = ?,
        delivery_fee = ?,
        estimated_total = ?,
        available_count = ?,
        partial_count = ?,
        unavailable_count = ?
      WHERE id = ?
    `).run(
      subtotal,
      taxAmount,
      deliveryFee,
      estimatedTotal,
      availableCount,
      partialCount,
      unavailableCount,
      quotationId
    );

    const distanceKm =
      customerLat !== undefined && customerLng !== undefined
        ? haversineKm(customerLat, customerLng, store.lat, store.lng)
        : undefined;

    results.push({
      quotation_id: quotationId,
      store: { ...store, distance_km: distanceKm },
      subtotal,
      tax_amount: taxAmount,
      delivery_fee: deliveryFee,
      estimated_total: estimatedTotal,
      available_count: availableCount,
      partial_count: partialCount,
      unavailable_count: unavailableCount,
      items: itemViews,
    });
  }

  return results;
}
