import type { ParsedGroceryItem } from './parser.js';

export const BUDGET_PLANNER_PROMPT_TEMPLATE = `You are an Indian household grocery budget planner.
Given a customer's budget in INR and timeframe/goal (e.g. "Rs 1500 mein mahine ka rashan"), create a balanced, realistic Kirana grocery list staying at or under the budget.
Prioritize staples first: wheat flour (aata), rice, cooking oil, dal, sugar, salt, tea, spices, soap/detergent.
Return strict JSON: { "budget_inr": number, "estimated_cost_inr": number, "summary": string, "items": [{ "raw_text", "product_name_normalized", "quantity", "unit", "brand_preference": null, "confidence": 0.95, "estimated_price": number }] }.`;

interface BudgetTemplateItem {
  product: string;
  hindi: string;
  qty: number;
  unit: ParsedGroceryItem['unit'];
  estimatedPrice: number;
  tier: 1 | 2 | 3; // 1 = core essentials, 2 = monthly additions, 3 = comfort/extras
}

const HOUSEHOLD_STAPLES: BudgetTemplateItem[] = [
  { product: 'wheat flour', hindi: 'aata', qty: 5, unit: 'kg', estimatedPrice: 220, tier: 1 },
  { product: 'basmati rice', hindi: 'chawal', qty: 2, unit: 'kg', estimatedPrice: 170, tier: 1 },
  { product: 'cooking oil', hindi: 'tel', qty: 1, unit: 'litre', estimatedPrice: 145, tier: 1 },
  { product: 'toor dal', hindi: 'toor dal', qty: 1, unit: 'kg', estimatedPrice: 155, tier: 1 },
  { product: 'sugar', hindi: 'cheeni', qty: 1, unit: 'kg', estimatedPrice: 48, tier: 1 },
  { product: 'salt', hindi: 'namak', qty: 1, unit: 'packet', estimatedPrice: 28, tier: 1 },
  { product: 'turmeric powder', hindi: 'haldi', qty: 200, unit: 'g', estimatedPrice: 55, tier: 1 },
  { product: 'red chilli powder', hindi: 'lal mirch', qty: 200, unit: 'g', estimatedPrice: 65, tier: 1 },
  { product: 'tea leaves', hindi: 'chai patti', qty: 250, unit: 'g', estimatedPrice: 120, tier: 1 },
  { product: 'moong dal', hindi: 'moong dal', qty: 1, unit: 'kg', estimatedPrice: 130, tier: 2 },
  { product: 'detergent powder', hindi: 'surf', qty: 1, unit: 'kg', estimatedPrice: 115, tier: 2 },
  { product: 'bath soap', hindi: 'sabun', qty: 3, unit: 'piece', estimatedPrice: 105, tier: 2 },
  { product: 'toothpaste', hindi: 'toothpaste', qty: 1, unit: 'piece', estimatedPrice: 65, tier: 2 },
  { product: 'gram flour (besan)', hindi: 'besan', qty: 500, unit: 'g', estimatedPrice: 55, tier: 2 },
  { product: 'potato', hindi: 'aloo', qty: 2, unit: 'kg', estimatedPrice: 70, tier: 2 },
  { product: 'onion', hindi: 'pyaz', qty: 2, unit: 'kg', estimatedPrice: 80, tier: 2 },
  { product: 'flattened rice (poha)', hindi: 'poha', qty: 500, unit: 'g', estimatedPrice: 45, tier: 3 },
  { product: 'semolina (suji)', hindi: 'suji', qty: 500, unit: 'g', estimatedPrice: 38, tier: 3 },
  { product: 'biscuits', hindi: 'biscuits', qty: 4, unit: 'packet', estimatedPrice: 40, tier: 3 },
  { product: 'ghee', hindi: 'ghee', qty: 500, unit: 'ml', estimatedPrice: 310, tier: 3 },
  { product: 'milk', hindi: 'doodh', qty: 2, unit: 'litre', estimatedPrice: 132, tier: 3 },
];

export function extractBudgetAmount(prompt: string): number {
  const cleaned = prompt.replace(/,/g, '');
  const match = cleaned.match(/(?:rs\.?|inr|₹)?\s*(\d{3,6})\s*(?:rupees|rs|₹|mein|me|under|budget)?/i);
  if (match) {
    return Math.max(200, Math.min(25000, Number(match[1])));
  }
  return 1500;
}

export function generateBudgetPlan(prompt: string): {
  budget_inr: number;
  estimated_cost_inr: number;
  summary: string;
  items: Array<ParsedGroceryItem & { estimated_price: number }>;
} {
  const budget = extractBudgetAmount(prompt);
  const selected: Array<ParsedGroceryItem & { estimated_price: number }> = [];
  let runningCost = 0;

  // Scale quantities proportionally for larger or smaller budgets
  const scale = budget >= 3000 ? 2 : 1;

  for (const staple of HOUSEHOLD_STAPLES) {
    const qty = staple.tier === 1 && scale > 1 ? staple.qty * scale : staple.qty;
    const cost = staple.tier === 1 && scale > 1 ? staple.estimatedPrice * scale : staple.estimatedPrice;

    if (runningCost + cost <= budget) {
      runningCost += cost;
      selected.push({
        raw_text: `${qty} ${staple.unit} ${staple.hindi}`,
        product_name_normalized: staple.product,
        quantity: qty,
        unit: staple.unit,
        brand_preference: null,
        confidence: 0.96,
        needs_confirmation: false,
        estimated_price: cost,
      });
    }
  }

  // If budget was very small (e.g. ₹300-₹600), include smaller packs so user still gets essentials
  if (selected.length < 3) {
    const miniEssentials: Array<ParsedGroceryItem & { estimated_price: number }> = [
      { raw_text: '2 kg aata', product_name_normalized: 'wheat flour', quantity: 2, unit: 'kg', brand_preference: null, confidence: 0.95, needs_confirmation: false, estimated_price: 95 },
      { raw_text: '1 kg chawal', product_name_normalized: 'basmati rice', quantity: 1, unit: 'kg', brand_preference: null, confidence: 0.95, needs_confirmation: false, estimated_price: 85 },
      { raw_text: '500 g toor dal', product_name_normalized: 'toor dal', quantity: 500, unit: 'g', brand_preference: null, confidence: 0.95, needs_confirmation: false, estimated_price: 80 },
      { raw_text: '1 packet namak', product_name_normalized: 'salt', quantity: 1, unit: 'packet', brand_preference: null, confidence: 0.95, needs_confirmation: false, estimated_price: 28 },
    ];
    for (const item of miniEssentials) {
      if (runningCost + item.estimated_price <= budget) {
        runningCost += item.estimated_price;
        selected.push(item);
      }
    }
  }

  return {
    budget_inr: budget,
    estimated_cost_inr: runningCost,
    summary: `Built a ${selected.length}-item essential Kirana basket totaling ₹${runningCost} (within your ₹${budget} budget). Edit any item below before requesting store quotes.`,
    items: selected,
  };
}
