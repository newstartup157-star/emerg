import { z } from 'zod';
import { config } from '../config.js';

export const ParsedItemSchema = z.object({
  raw_text: z.string(),
  product_name_normalized: z.string(),
  quantity: z.number().positive(),
  unit: z.enum(['kg', 'g', 'litre', 'ml', 'dozen', 'packet', 'piece', 'bottle', 'box']),
  brand_preference: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  needs_confirmation: z.boolean().optional(),
});

export type ParsedGroceryItem = z.infer<typeof ParsedItemSchema>;

export const PARSING_PROMPT_TEMPLATE = `You are a multilingual Indian Kirana grocery assistant.
Parse the customer's voice transcript (Hindi, English, Hinglish, or regional terms) into a strict JSON array.
Each item MUST have:
- raw_text: original phrase from transcript
- product_name_normalized: canonical English grocery product name (e.g. "aata" -> "wheat flour", "tel" -> "cooking oil", "cheeni" -> "sugar", "ande" -> "eggs", "doodh" -> "milk")
- quantity: positive number (convert Hindi words like "paanch sau" -> 500, "aadha" -> 0.5, "dedh" -> 1.5, "ek darjan" -> 1)
- unit: one of ["kg", "g", "litre", "ml", "dozen", "packet", "piece", "bottle", "box"]
- brand_preference: brand name string if mentioned (e.g. "Aashirvaad", "Amul", "Tata"), otherwise null
- confidence: float between 0.0 and 1.0 (use < 0.75 if quantity/product is ambiguous)

Return ONLY valid JSON array, no markdown fences or extra commentary.`;

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

const WORD_NUMBERS: Array<[RegExp, number]> = [
  [/\b(?:paanch\s*sau|panch\s*sau|पांच\s*सौ|पाँच\s*सौ)\b/gi, 500],
  [/\b(?:dhai\s*sau|ढाई\s*सौ)\b/gi, 250],
  [/\b(?:do\s*sau|दो\s*सौ)\b/gi, 200],
  [/\b(?:ek\s*sau|sau|एक\s*सौ|सौ)\b/gi, 100],
  [/\b(?:dedh|डेढ़)\b/gi, 1.5],
  [/\b(?:dhai|ढाई)\b/gi, 2.5],
  [/\b(?:sawa|सवा)\b/gi, 1.25],
  [/\b(?:aadha|aadhi|adha|half|आधा|आधी)\b/gi, 0.5],
  [/\b(?:paav|pao|quarter|पाव)\b/gi, 0.25],
  [/\b(?:ek|one|एक)\b/gi, 1],
  [/\b(?:do|two|दो)\b/gi, 2],
  [/\b(?:teen|three|तीन)\b/gi, 3],
  [/\b(?:chaar|char|four|चार)\b/gi, 4],
  [/\b(?:paanch|panch|five|पांच|पाँच)\b/gi, 5],
  [/\b(?:chhah|chhe|che|six|छह|छे)\b/gi, 6],
  [/\b(?:saat|seven|सात)\b/gi, 7],
  [/\b(?:aath|eight|आठ)\b/gi, 8],
  [/\b(?:nau|nine|नौ)\b/gi, 9],
  [/\b(?:das|ten|दस)\b/gi, 10],
  [/\b(?:baara|barah|twelve|बारह)\b/gi, 12],
];

const UNIT_PATTERNS: Array<{ regex: RegExp; unit: ParsedGroceryItem['unit'] }> = [
  { regex: /\b(?:kilo|kilogram|kilograms|kgs?|किलो|किग्रा)\b/gi, unit: 'kg' },
  { regex: /\b(?:gram|grams|gms?|gm|g|ग्राम)\b/gi, unit: 'g' },
  { regex: /\b(?:litre|litres|liter|liters|ltrs?|ltr|l|लीटर)\b/gi, unit: 'litre' },
  { regex: /\b(?:ml|millilitre|milliliter|मिली)\b/gi, unit: 'ml' },
  { regex: /\b(?:dozen|dozens|darjan|दर्जन)\b/gi, unit: 'dozen' },
  { regex: /\b(?:packet|packets|pack|packs|pkts?|पैकेट)\b/gi, unit: 'packet' },
  { regex: /\b(?:bottle|bottles|botal|बोतल)\b/gi, unit: 'bottle' },
  { regex: /\b(?:box|boxes|dabba|डिब्बा)\b/gi, unit: 'box' },
  { regex: /\b(?:piece|pieces|pcs?|nag|पीस|नग)\b/gi, unit: 'piece' },
];

const BRAND_LIST = [
  'Aashirvaad', 'Fortune', 'Amul', 'Tata', 'Surf Excel', 'Maggi', 'Parle-G', 'Parle',
  'Britannia', 'Colgate', 'Dettol', 'Lifebuoy', 'MDH', 'Everest', 'Daawat', 'India Gate',
  'Mother Dairy', 'Saffola', 'Dhara', 'Haldiram', 'Patanjali', 'Kissan', 'Nescafe',
  'Bru', 'Red Label', 'Taj Mahal', 'Tide', 'Rin', 'Ariel', 'Vim', 'Harpic', 'Lizol',
  'Dove', 'Clinic Plus', 'Sunsilk', 'Pepsodent', 'Nirma', 'Bournvita', 'Horlicks',
  'Good Day', 'Marie Gold', 'Sundrop', 'Gemini', 'MTR', 'Catch',
];

const CANONICAL_MAPPINGS: Array<{ aliases: string[]; canonical: string; defaultUnit: ParsedGroceryItem['unit'] }> = [
  { aliases: ['aata', 'atta', 'gehu aata', 'gehun ka aata', 'wheat flour', 'chakki atta', 'आटा'], canonical: 'wheat flour', defaultUnit: 'kg' },
  { aliases: ['besan', 'gram flour', 'बेसन'], canonical: 'gram flour (besan)', defaultUnit: 'g' },
  { aliases: ['maida', 'refined flour', 'मैदा'], canonical: 'refined flour (maida)', defaultUnit: 'g' },
  { aliases: ['suji', 'sooji', 'rava', 'semolina', 'सूजी'], canonical: 'semolina (suji)', defaultUnit: 'g' },
  { aliases: ['poha', 'chiwda', 'flattened rice', 'पोहा'], canonical: 'flattened rice (poha)', defaultUnit: 'g' },
  { aliases: ['chawal', 'rice', 'basmati rice', 'basmati', 'sona masoori', 'चावल'], canonical: 'basmati rice', defaultUnit: 'kg' },
  { aliases: ['tel', 'cooking oil', 'refined oil', 'mustard oil', 'sarso tel', 'sunflower oil', 'तेल'], canonical: 'cooking oil', defaultUnit: 'litre' },
  { aliases: ['ghee', 'desi ghee', 'घी'], canonical: 'ghee', defaultUnit: 'litre' },
  { aliases: ['cheeni', 'chini', 'shakkar', 'sugar', 'चीनी', 'शक्कर'], canonical: 'sugar', defaultUnit: 'g' },
  { aliases: ['gud', 'jaggery', 'गुड़'], canonical: 'jaggery', defaultUnit: 'g' },
  { aliases: ['namak', 'salt', 'iodized salt', 'sendha namak', 'नमक'], canonical: 'salt', defaultUnit: 'packet' },
  { aliases: ['ande', 'anda', 'egg', 'eggs', 'अंडे', 'अंडा'], canonical: 'eggs', defaultUnit: 'piece' },
  { aliases: ['doodh', 'milk', 'taza milk', 'full cream milk', 'toned milk', 'दूध'], canonical: 'milk', defaultUnit: 'litre' },
  { aliases: ['dahi', 'curd', 'yogurt', 'दही'], canonical: 'curd', defaultUnit: 'packet' },
  { aliases: ['paneer', 'cottage cheese', 'पनीर'], canonical: 'paneer', defaultUnit: 'g' },
  { aliases: ['makkhan', 'butter', 'मक्खन'], canonical: 'butter', defaultUnit: 'g' },
  { aliases: ['toor dal', 'arhar dal', 'tuvar dal', 'dal', 'daal', 'तूर दाल', 'दाल'], canonical: 'toor dal', defaultUnit: 'kg' },
  { aliases: ['moong dal', 'mung dal', 'मूंग दाल'], canonical: 'moong dal', defaultUnit: 'g' },
  { aliases: ['masoor dal', 'मसूर दाल'], canonical: 'masoor dal', defaultUnit: 'g' },
  { aliases: ['chana dal', 'चना दाल'], canonical: 'chana dal', defaultUnit: 'g' },
  { aliases: ['rajma', 'kidney beans', 'राजमा'], canonical: 'rajma', defaultUnit: 'g' },
  { aliases: ['chole', 'kabuli chana', 'chickpeas', 'छोले'], canonical: 'kabuli chana', defaultUnit: 'g' },
  { aliases: ['haldi', 'turmeric', 'turmeric powder', 'हल्दी'], canonical: 'turmeric powder', defaultUnit: 'g' },
  { aliases: ['papad', 'papads', 'ghar ka papad', 'moong papad', 'urad papad', 'khichiya', 'पापड़', 'पापड'], canonical: 'papad (ghar ka papad)', defaultUnit: 'packet' },
  { aliases: ['lal mirch', 'mirch', 'mirchi', 'red chilli powder', 'chilli powder', 'मिर्च'], canonical: 'red chilli powder', defaultUnit: 'g' },
  { aliases: ['dhaniya powder', 'dhania', 'coriander powder', 'धनिया'], canonical: 'coriander powder', defaultUnit: 'g' },
  { aliases: ['jeera', 'cumin', 'cumin seeds', 'जीरा'], canonical: 'cumin seeds', defaultUnit: 'g' },
  { aliases: ['garam masala', 'गरम मसाला'], canonical: 'garam masala', defaultUnit: 'packet' },
  { aliases: ['chai patti', 'chai', 'tea', 'tea leaves', 'चाय पत्ती', 'चाय'], canonical: 'tea leaves', defaultUnit: 'g' },
  { aliases: ['coffee', 'instant coffee', 'कॉफी'], canonical: 'instant coffee', defaultUnit: 'g' },
  { aliases: ['biscuit', 'biscuits', 'biskut', 'parle-g', 'marie', 'बिस्कुट'], canonical: 'biscuits', defaultUnit: 'packet' },
  { aliases: ['maggi', 'noodles', 'instant noodles', 'मैगी'], canonical: 'instant noodles', defaultUnit: 'packet' },
  { aliases: ['bread', 'brown bread', 'pav', 'ब्रेड'], canonical: 'bread', defaultUnit: 'packet' },
  { aliases: ['aloo', 'alu', 'potato', 'potatoes', 'आलू'], canonical: 'potato', defaultUnit: 'kg' },
  { aliases: ['pyaz', 'pyaaz', 'kanda', 'onion', 'onions', 'प्याज'], canonical: 'onion', defaultUnit: 'kg' },
  { aliases: ['tamatar', 'tomato', 'tomatoes', 'टमाटर'], canonical: 'tomato', defaultUnit: 'kg' },
  { aliases: ['adrak', 'ginger', 'अदरक'], canonical: 'ginger', defaultUnit: 'g' },
  { aliases: ['lehsun', 'lahsun', 'garlic', 'लहसुन'], canonical: 'garlic', defaultUnit: 'g' },
  { aliases: ['kela', 'banana', 'bananas', 'केला'], canonical: 'banana', defaultUnit: 'dozen' },
  { aliases: ['seb', 'apple', 'सेब'], canonical: 'apple', defaultUnit: 'kg' },
  { aliases: ['sabun', 'soap', 'bath soap', 'साबुन'], canonical: 'bath soap', defaultUnit: 'piece' },
  { aliases: ['detergent', 'washing powder', 'surf', 'kapde dhone ka powder', 'सर्फ'], canonical: 'detergent powder', defaultUnit: 'kg' },
  { aliases: ['dishwash', 'bartan bar', 'bartan sabun', 'vim bar'], canonical: 'dishwash bar', defaultUnit: 'piece' },
  { aliases: ['toothpaste', 'paste', 'manjan', 'टूथपेस्ट'], canonical: 'toothpaste', defaultUnit: 'piece' },
  { aliases: ['shampoo', 'शैम्पू'], canonical: 'shampoo', defaultUnit: 'bottle' },
  { aliases: ['hair oil', 'tel baal', 'coconut oil', 'nariyal tel'], canonical: 'coconut oil', defaultUnit: 'bottle' },
  { aliases: ['namkeen', 'bhujia', 'bhujiya', 'mixture', 'नमकीन'], canonical: 'namkeen', defaultUnit: 'packet' },
  { aliases: ['soya chunks', 'nutrela', 'soya badi'], canonical: 'soya chunks', defaultUnit: 'packet' },
  { aliases: ['tomato ketchup', 'sauce', 'ketchup'], canonical: 'tomato ketchup', defaultUnit: 'bottle' },
  { aliases: ['jam', 'fruit jam'], canonical: 'mixed fruit jam', defaultUnit: 'bottle' },
  { aliases: ['agarbatti', 'incense sticks', 'अगरबत्ती'], canonical: 'incense sticks', defaultUnit: 'packet' },
  { aliases: ['matchbox', 'machis', 'माचिस'], canonical: 'matchbox', defaultUnit: 'packet' },
];

function normalizeDigits(text: string): string {
  return text.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);
}

function splitClauses(transcript: string): string[] {
  const cleaned = normalizeDigits(transcript)
    .replace(/\b(?:mujhe|hume|chahiye|chahie|dedo|de do|bhejo|bhej do|laado|please|pls|bhai|bhaiya|uncle|ji|चाहिए|दे दो|भेज दो|मुझे)\b/gi, ' ')
    .replace(/\s+(?:aur|and|tatha|phir|also|plus|और|तथा)\s+/gi, ', ')
    .replace(/[;\n|]+/g, ', ');

  return cleaned
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function parseSingleClause(rawClause: string): ParsedGroceryItem | null {
  let working = rawClause.trim();
  if (!working) return null;

  // 1. Extract brand preference
  let brandPreference: string | null = null;
  for (const brand of BRAND_LIST) {
    const brandRegex = new RegExp(`\\b${brand.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
    if (brandRegex.test(working)) {
      brandPreference = brand;
      working = working.replace(brandRegex, ' ').trim();
      break;
    }
  }

  // 2. Replace Hindi word numbers with numeric values
  for (const [pattern, value] of WORD_NUMBERS) {
    working = working.replace(pattern, ` ${value} `);
  }

  // 3. Extract quantity
  let quantity = 1;
  let hasExplicitQuantity = false;
  const qtyMatch = working.match(/(\d+(?:\.\d+)?)/);
  if (qtyMatch) {
    const parsedNum = Number(qtyMatch[1]);
    if (!Number.isNaN(parsedNum) && parsedNum > 0) {
      quantity = parsedNum;
      hasExplicitQuantity = true;
      working = working.replace(qtyMatch[0], ' ').trim();
    }
  }

  // 4. Extract unit
  let detectedUnit: ParsedGroceryItem['unit'] | null = null;
  for (const up of UNIT_PATTERNS) {
    if (up.regex.test(working)) {
      detectedUnit = up.unit;
      working = working.replace(up.regex, ' ').trim();
      break;
    }
  }

  // Handle "500g" / "2kg" glued together if missed earlier
  const gluedMatch = rawClause.match(/(\d+(?:\.\d+)?)\s*(kg|g|gm|ml|l|ltr)\b/i);
  if (gluedMatch && !detectedUnit) {
    const u = gluedMatch[2].toLowerCase();
    if (u === 'kg') detectedUnit = 'kg';
    else if (u === 'g' || u === 'gm') detectedUnit = 'g';
    else if (u === 'ml') detectedUnit = 'ml';
    else if (u === 'l' || u === 'ltr') detectedUnit = 'litre';
  }

  // Clean filler prepositions
  const candidateName = working
    .replace(/\b(?:ka|ki|ke|of|wala|wali|wale|का|की|के)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 5. Match against canonical Hindi/Hinglish/English mapping
  const lowerCandidate = candidateName.toLowerCase();
  let productNormalized = lowerCandidate;
  let defaultUnit: ParsedGroceryItem['unit'] = 'piece';
  let matchedDictionary = false;

  // Sort aliases longest-first so "toor dal" matches before "dal"
  const flatAliases = CANONICAL_MAPPINGS.flatMap((m) =>
    m.aliases.map((alias) => ({ alias, canonical: m.canonical, defaultUnit: m.defaultUnit }))
  ).sort((a, b) => b.alias.length - a.alias.length);

  for (const entry of flatAliases) {
    if (
      lowerCandidate === entry.alias ||
      lowerCandidate.includes(entry.alias) ||
      (brandPreference && `${brandPreference.toLowerCase()} ${lowerCandidate}`.includes(entry.alias))
    ) {
      productNormalized = entry.canonical;
      defaultUnit = entry.defaultUnit;
      matchedDictionary = true;
      break;
    }
  }

  // Edge case: if only brand was spoken (e.g. "2 packet Maggi"), infer product
  if (!matchedDictionary && brandPreference) {
    const brandLower = brandPreference.toLowerCase();
    if (brandLower === 'maggi') {
      productNormalized = 'instant noodles';
      defaultUnit = 'packet';
      matchedDictionary = true;
    } else if (brandLower === 'parle-g' || brandLower === 'parle' || brandLower === 'good day' || brandLower === 'marie gold') {
      productNormalized = 'biscuits';
      defaultUnit = 'packet';
      matchedDictionary = true;
    } else if (brandLower === 'vim') {
      productNormalized = 'dishwash bar';
      defaultUnit = 'piece';
      matchedDictionary = true;
    } else if (!productNormalized) {
      productNormalized = brandPreference.toLowerCase();
    }
  }

  if (!productNormalized) return null;

  const finalUnit = detectedUnit || defaultUnit;

  // 6. Compute realistic confidence score
  let confidence = 0.62;
  if (matchedDictionary) confidence += 0.25;
  if (hasExplicitQuantity) confidence += 0.08;
  if (detectedUnit) confidence += 0.04;
  if (productNormalized.split(' ').length > 4 || productNormalized.length < 3) confidence -= 0.2;
  if (!matchedDictionary && !hasExplicitQuantity) confidence -= 0.15;
  confidence = Math.max(0.25, Math.min(0.99, Number(confidence.toFixed(2))));

  return {
    raw_text: rawClause.trim(),
    product_name_normalized: productNormalized,
    quantity,
    unit: finalUnit,
    brand_preference: brandPreference,
    confidence,
    needs_confirmation: confidence < 0.78,
  };
}

export function deterministicParseTranscript(transcript: string): ParsedGroceryItem[] {
  const clauses = splitClauses(transcript);
  const results: ParsedGroceryItem[] = [];
  for (const clause of clauses) {
    const parsed = parseSingleClause(clause);
    if (parsed) results.push(parsed);
  }
  return results;
}

export async function parseTranscriptToItems(transcript: string): Promise<{
  items: ParsedGroceryItem[];
  provider: string;
  prompt_used: string;
}> {
  const trimmed = transcript.trim();
  if (!trimmed) {
    return { items: [], provider: 'local-hinglish-nlp', prompt_used: PARSING_PROMPT_TEMPLATE };
  }

  if (config.llmProvider === 'openai' && config.openaiApiKey) {
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.openaiApiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0.1,
          messages: [
            { role: 'system', content: PARSING_PROMPT_TEMPLATE },
            { role: 'user', content: trimmed },
          ],
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { choices: Array<{ message: { content: string } }> };
        const rawJson = data.choices[0]?.message?.content?.replace(/```json|```/g, '').trim() || '[]';
        const parsed = z.array(ParsedItemSchema).parse(JSON.parse(rawJson));
        return {
          items: parsed.map((it) => ({ ...it, needs_confirmation: it.confidence < 0.78 })),
          provider: 'openai-gpt-4o-mini',
          prompt_used: PARSING_PROMPT_TEMPLATE,
        };
      }
    } catch {
      // Fallback safely to deterministic parser
    }
  }

  if (config.llmProvider === 'gemini' && config.geminiApiKey) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${config.geminiApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${PARSING_PROMPT_TEMPLATE}\n\nTranscript: ${trimmed}` }] }],
          }),
        }
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        const rawJson = rawText.replace(/```json|```/g, '').trim();
        const parsed = z.array(ParsedItemSchema).parse(JSON.parse(rawJson));
        return {
          items: parsed.map((it) => ({ ...it, needs_confirmation: it.confidence < 0.78 })),
          provider: 'gemini-flash',
          prompt_used: PARSING_PROMPT_TEMPLATE,
        };
      }
    } catch {
      // Fallback safely to deterministic parser
    }
  }

  return {
    items: deterministicParseTranscript(trimmed),
    provider: 'local-hinglish-nlp',
    prompt_used: PARSING_PROMPT_TEMPLATE,
  };
}
