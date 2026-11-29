import type { DatabaseSync } from 'node:sqlite';

export interface InventoryRow {
  id: string;
  store_id: string;
  product_id: string | null;
  sku_name: string;
  brand: string | null;
  category: string;
  pack_size: number;
  unit: string;
  price: number;
  stock_qty: number;
  in_stock: number;
  aliases_text: string;
}

export interface AlternativeSuggestion {
  inventory_id: string;
  sku_name: string;
  brand: string | null;
  category: string;
  pack_size: number;
  unit: string;
  price: number;
  stock_qty: number;
  reason: string;
}

export interface ItemMatchResult {
  inventory: InventoryRow | null;
  match_status: 'available' | 'partial' | 'unavailable';
  match_score: number;
  fulfilled_qty: number;
  unit_price: number;
  line_total: number;
  alternatives: AlternativeSuggestion[];
}

export const ALTERNATIVES_PROMPT_TEMPLATE = `You are a helpful Indian Kirana store assistant.
When a requested grocery item is out of stock or unavailable at the store, recommend up to 3 practical in-stock alternatives from the store's inventory.
Prioritize:
1. Same product category & canonical item (different brand or pack size)
2. Similar functional substitute (e.g. Toor Dal -> Moong Dal, Sunflower Oil -> Mustard/Soyabean Oil)
Return JSON: [{ "inventory_id", "reason" }].`;

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function charTrigrams(text: string): Map<string, number> {
  const padded = `  ${normalizeText(text)}  `;
  const vec = new Map<string, number>();
  for (let i = 0; i <= padded.length - 3; i++) {
    const tri = padded.slice(i, i + 3);
    vec.set(tri, (vec.get(tri) || 0) + 1);
  }
  return vec;
}

/**
 * Computes dense character trigram cosine similarity (lightweight local semantic embedding proxy).
 */
export function trigramCosineSimilarity(a: string, b: string): number {
  const va = charTrigrams(a);
  const vb = charTrigrams(b);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of va.entries()) {
    normA += v * v;
    if (vb.has(k)) dot += v * (vb.get(k) || 0);
  }
  for (const v of vb.values()) normB += v * v;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function tokenOverlapScore(query: string, target: string): number {
  const qTokens = new Set(normalizeText(query).split(' ').filter(Boolean));
  const tTokens = new Set(normalizeText(target).split(' ').filter(Boolean));
  if (qTokens.size === 0 || tTokens.size === 0) return 0;
  let hits = 0;
  for (const qt of qTokens) {
    if (tTokens.has(qt)) {
      hits += 1;
    } else {
      for (const tt of tTokens) {
        if (tt.includes(qt) || qt.includes(tt)) {
          hits += 0.7;
          break;
        }
      }
    }
  }
  return Math.min(1, hits / qTokens.size);
}

export function computeMatchScore(
  requestedName: string,
  brandPreference: string | null,
  item: InventoryRow
): number {
  const query = normalizeText(requestedName);
  const sku = normalizeText(item.sku_name);
  const aliases = normalizeText(item.aliases_text || '');
  const combinedTarget = `${sku} ${aliases}`.trim();

  if (sku === query || aliases.split(' ').includes(query)) return 0.99;

  const overlap = tokenOverlapScore(query, combinedTarget);
  const cosine = Math.max(trigramCosineSimilarity(query, sku), trigramCosineSimilarity(query, aliases));
  const maxLen = Math.max(query.length, sku.length, 1);
  const levSim = 1 - levenshtein(query, sku) / maxLen;

  let score = 0.48 * overlap + 0.37 * cosine + 0.15 * Math.max(0, levSim);

  if (brandPreference && item.brand) {
    const bPref = normalizeText(brandPreference);
    const bItem = normalizeText(item.brand);
    if (bItem.includes(bPref) || bPref.includes(bItem)) {
      score = Math.min(1, score + 0.15);
    }
  }

  return Number(Math.max(0, Math.min(1, score)).toFixed(3));
}

/**
 * Converts a requested quantity & unit into inventory pack units.
 */
export function convertToInventoryPacks(
  requestedQty: number,
  requestedUnit: string,
  packSize: number,
  inventoryUnit: string
): { packsNeeded: number; compatible: boolean } {
  const rUnit = requestedUnit.toLowerCase();
  const iUnit = inventoryUnit.toLowerCase();
  const safePack = packSize > 0 ? packSize : 1;

  if (rUnit === iUnit) {
    return { packsNeeded: Math.ceil(requestedQty / safePack), compatible: true };
  }
  if (rUnit === 'g' && iUnit === 'kg') {
    const qtyInKg = requestedQty / 1000;
    return { packsNeeded: Math.max(1, Math.round((qtyInKg / safePack) * 100) / 100), compatible: true };
  }
  if (rUnit === 'kg' && iUnit === 'g') {
    const qtyInG = requestedQty * 1000;
    return { packsNeeded: Math.ceil(qtyInG / safePack), compatible: true };
  }
  if (rUnit === 'ml' && iUnit === 'litre') {
    const qtyInL = requestedQty / 1000;
    return { packsNeeded: Math.max(1, Math.round((qtyInL / safePack) * 100) / 100), compatible: true };
  }
  if (rUnit === 'litre' && iUnit === 'ml') {
    const qtyInMl = requestedQty * 1000;
    return { packsNeeded: Math.ceil(qtyInMl / safePack), compatible: true };
  }
  if (rUnit === 'dozen' && iUnit === 'piece') {
    return { packsNeeded: Math.ceil((requestedQty * 12) / safePack), compatible: true };
  }
  if (rUnit === 'piece' && iUnit === 'dozen') {
    return { packsNeeded: Math.max(0.5, requestedQty / 12), compatible: true };
  }
  // Fallback when unit differs (e.g. packet vs kg)
  return { packsNeeded: Math.ceil(requestedQty), compatible: false };
}

export function findAlternatives(
  inventoryList: InventoryRow[],
  targetItem: InventoryRow | null,
  requestedName: string
): AlternativeSuggestion[] {
  const candidates = inventoryList.filter(
    (row) => row.in_stock === 1 && row.stock_qty > 0 && (!targetItem || row.id !== targetItem.id)
  );

  const scored = candidates
    .map((row) => {
      let altScore = computeMatchScore(requestedName, null, row);
      let reason = 'Similar item in stock';
      if (targetItem && row.category === targetItem.category) {
        altScore += 0.25;
        reason =
          targetItem.brand && row.brand && targetItem.brand !== row.brand
            ? `Same category (${row.category}), alternative brand (${row.brand})`
            : `Same category (${row.category}), different pack/variant`;
      }
      return { row, altScore, reason };
    })
    .filter((entry) => entry.altScore >= 0.35)
    .sort((a, b) => b.altScore - a.altScore)
    .slice(0, 3);

  return scored.map(({ row, reason }) => ({
    inventory_id: row.id,
    sku_name: row.sku_name,
    brand: row.brand,
    category: row.category,
    pack_size: row.pack_size,
    unit: row.unit,
    price: row.price,
    stock_qty: row.stock_qty,
    reason,
  }));
}

export function matchItemAgainstStoreInventory(
  db: DatabaseSync,
  storeId: string,
  requestedName: string,
  requestedQty: number,
  requestedUnit: string,
  brandPreference: string | null
): ItemMatchResult {
  const inventory = db
    .prepare('SELECT * FROM store_inventory WHERE store_id = ?')
    .all(storeId) as unknown as InventoryRow[];

  let bestRow: InventoryRow | null = null;
  let bestScore = 0;

  for (const row of inventory) {
    const score = computeMatchScore(requestedName, brandPreference, row);
    // Slight preference to in-stock item on tie
    const tieAdjusted = score + (row.in_stock === 1 && row.stock_qty > 0 ? 0.02 : 0);
    if (tieAdjusted > bestScore) {
      bestScore = tieAdjusted;
      bestRow = row;
    }
  }

  const normalizedScore = Math.min(1, Number(bestScore.toFixed(3)));

  if (!bestRow || normalizedScore < 0.36) {
    return {
      inventory: null,
      match_status: 'unavailable',
      match_score: normalizedScore,
      fulfilled_qty: 0,
      unit_price: 0,
      line_total: 0,
      alternatives: findAlternatives(inventory, null, requestedName),
    };
  }

  if (bestRow.in_stock === 0 || bestRow.stock_qty <= 0) {
    return {
      inventory: bestRow,
      match_status: 'unavailable',
      match_score: normalizedScore,
      fulfilled_qty: 0,
      unit_price: bestRow.price,
      line_total: 0,
      alternatives: findAlternatives(inventory, bestRow, requestedName),
    };
  }

  const { packsNeeded } = convertToInventoryPacks(
    requestedQty,
    requestedUnit,
    bestRow.pack_size,
    bestRow.unit
  );

  // Price per inventory unit (pack)
  if (bestRow.stock_qty >= packsNeeded) {
    const lineTotal = Number((packsNeeded * bestRow.price).toFixed(2));
    return {
      inventory: bestRow,
      match_status: 'available',
      match_score: normalizedScore,
      fulfilled_qty: packsNeeded,
      unit_price: bestRow.price,
      line_total: lineTotal,
      alternatives: [],
    };
  }

  // Partial stock available
  const partialQty = Math.floor(bestRow.stock_qty * 100) / 100;
  const lineTotal = Number((partialQty * bestRow.price).toFixed(2));
  return {
    inventory: bestRow,
    match_status: 'partial',
    match_score: normalizedScore,
    fulfilled_qty: partialQty,
    unit_price: bestRow.price,
    line_total: lineTotal,
    alternatives: findAlternatives(inventory, bestRow, requestedName),
  };
}
