import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getDb } from './client.js';
import { runMigrations } from './migrate.js';
import { hashPassword } from '../middleware/auth.js';

interface CatalogSeed {
  canonical: string;
  en: string;
  hi: string;
  category: string;
  unit: string;
  packSize: number;
  basePrice: number;
  brand: string;
  aliases: string[];
  gst: number;
}

export const CATALOG_PRODUCTS: CatalogSeed[] = [
  { canonical: 'wheat flour', en: 'Aashirvaad Shudh Chakki Atta', hi: 'आशीर्वाद आटा', category: 'Flours & Grains', unit: 'kg', packSize: 1, basePrice: 46, brand: 'Aashirvaad', aliases: ['aata', 'atta', 'gehu aata', 'wheat flour'], gst: 0 },
  { canonical: 'gram flour (besan)', en: 'Fortune Chana Besan', hi: 'बेसन', category: 'Flours & Grains', unit: 'g', packSize: 500, basePrice: 54, brand: 'Fortune', aliases: ['besan', 'gram flour'], gst: 0 },
  { canonical: 'refined flour (maida)', en: 'Rajdhani Maida', hi: 'मैदा', category: 'Flours & Grains', unit: 'g', packSize: 500, basePrice: 32, brand: 'Rajdhani', aliases: ['maida', 'refined flour'], gst: 0 },
  { canonical: 'semolina (suji)', en: 'Rajdhani Bombay Suji', hi: 'सूजी / रवा', category: 'Flours & Grains', unit: 'g', packSize: 500, basePrice: 36, brand: 'Rajdhani', aliases: ['suji', 'sooji', 'rava', 'semolina'], gst: 0 },
  { canonical: 'flattened rice (poha)', en: 'Tata Sampann Thick Poha', hi: 'पोहा', category: 'Flours & Grains', unit: 'g', packSize: 500, basePrice: 44, brand: 'Tata', aliases: ['poha', 'chiwda', 'flattened rice'], gst: 0 },
  { canonical: 'basmati rice', en: 'India Gate Basmati Rice', hi: 'बासमती चावल', category: 'Flours & Grains', unit: 'kg', packSize: 1, basePrice: 92, brand: 'India Gate', aliases: ['chawal', 'rice', 'basmati'], gst: 0 },
  { canonical: 'toor dal', en: 'Tata Sampann Toor Dal', hi: 'तूर / अरहर दाल', category: 'Pulses & Lentils', unit: 'kg', packSize: 1, basePrice: 158, brand: 'Tata', aliases: ['toor dal', 'arhar dal', 'dal', 'daal'], gst: 0 },
  { canonical: 'moong dal', en: 'Tata Sampann Yellow Moong Dal', hi: 'मूंग दाल', category: 'Pulses & Lentils', unit: 'g', packSize: 500, basePrice: 74, brand: 'Tata', aliases: ['moong dal', 'mung dal'], gst: 0 },
  { canonical: 'masoor dal', en: 'Organic Masoor Dal', hi: 'मसूर दाल', category: 'Pulses & Lentils', unit: 'g', packSize: 500, basePrice: 68, brand: 'Natureland', aliases: ['masoor dal'], gst: 0 },
  { canonical: 'chana dal', en: 'Fortune Chana Dal', hi: 'चना दाल', category: 'Pulses & Lentils', unit: 'g', packSize: 500, basePrice: 62, brand: 'Fortune', aliases: ['chana dal'], gst: 0 },
  { canonical: 'rajma', en: 'Kashmiri Red Rajma', hi: 'राजमा', category: 'Pulses & Lentils', unit: 'g', packSize: 500, basePrice: 88, brand: 'Tata', aliases: ['rajma', 'kidney beans'], gst: 0 },
  { canonical: 'kabuli chana', en: 'Kabuli Chana', hi: 'काबुली चना / छोले', category: 'Pulses & Lentils', unit: 'g', packSize: 500, basePrice: 82, brand: 'Tata', aliases: ['chole', 'kabuli chana', 'chickpeas'], gst: 0 },
  { canonical: 'cooking oil', en: 'Fortune Sunlite Refined Oil', hi: 'खाना पकाने का तेल', category: 'Oils & Ghee', unit: 'litre', packSize: 1, basePrice: 145, brand: 'Fortune', aliases: ['tel', 'cooking oil', 'refined oil', 'sunflower oil'], gst: 5 },
  { canonical: 'mustard oil', en: 'Dhara Kachi Ghani Mustard Oil', hi: 'सरसों का तेल', category: 'Oils & Ghee', unit: 'litre', packSize: 1, basePrice: 162, brand: 'Dhara', aliases: ['sarso tel', 'mustard oil', 'tel'], gst: 5 },
  { canonical: 'ghee', en: 'Amul Pure Cow Ghee', hi: 'देसी घी', category: 'Oils & Ghee', unit: 'ml', packSize: 500, basePrice: 315, brand: 'Amul', aliases: ['ghee', 'desi ghee'], gst: 12 },
  { canonical: 'sugar', en: 'Uttam Sulphurless Sugar', hi: 'चीनी', category: 'Essentials', unit: 'g', packSize: 500, basePrice: 26, brand: 'Uttam', aliases: ['cheeni', 'chini', 'shakkar', 'sugar'], gst: 0 },
  { canonical: 'jaggery', en: 'Organic Kolhapuri Jaggery', hi: 'गुड़', category: 'Essentials', unit: 'g', packSize: 500, basePrice: 48, brand: 'Patanjali', aliases: ['gud', 'jaggery'], gst: 0 },
  { canonical: 'salt', en: 'Tata Iodized Salt', hi: 'टाटा नमक', category: 'Essentials', unit: 'packet', packSize: 1, basePrice: 28, brand: 'Tata', aliases: ['namak', 'salt', 'tata namak'], gst: 0 },
  { canonical: 'eggs', en: 'Farm Fresh White Eggs', hi: 'अंडे', category: 'Dairy & Eggs', unit: 'piece', packSize: 1, basePrice: 8, brand: 'FarmFresh', aliases: ['ande', 'anda', 'egg', 'eggs'], gst: 0 },
  { canonical: 'milk', en: 'Amul Taaza Toned Milk', hi: 'अमूल दूध', category: 'Dairy & Eggs', unit: 'litre', packSize: 1, basePrice: 56, brand: 'Amul', aliases: ['doodh', 'milk'], gst: 0 },
  { canonical: 'curd', en: 'Mother Dairy Classic Dahi', hi: 'दही', category: 'Dairy & Eggs', unit: 'packet', packSize: 1, basePrice: 35, brand: 'Mother Dairy', aliases: ['dahi', 'curd'], gst: 0 },
  { canonical: 'paneer', en: 'Amul Malai Paneer', hi: 'पनीर', category: 'Dairy & Eggs', unit: 'g', packSize: 200, basePrice: 92, brand: 'Amul', aliases: ['paneer', 'cottage cheese'], gst: 5 },
  { canonical: 'butter', en: 'Amul Pasteurised Butter', hi: 'अमूल मक्खन', category: 'Dairy & Eggs', unit: 'g', packSize: 100, basePrice: 58, brand: 'Amul', aliases: ['makkhan', 'butter'], gst: 12 },
  { canonical: 'turmeric powder', en: 'MDH Haldi Powder', hi: 'हल्दी पाउडर', category: 'Spices', unit: 'g', packSize: 100, basePrice: 34, brand: 'MDH', aliases: ['haldi', 'turmeric powder', 'turmeric'], gst: 5 },
  { canonical: 'red chilli powder', en: 'Everest Tikhalal Chilli Powder', hi: 'लाल मिर्च पाउडर', category: 'Spices', unit: 'g', packSize: 100, basePrice: 44, brand: 'Everest', aliases: ['lal mirch', 'mirch', 'red chilli powder'], gst: 5 },
  { canonical: 'coriander powder', en: 'Catch Dhania Powder', hi: 'धनिया पाउडर', category: 'Spices', unit: 'g', packSize: 100, basePrice: 32, brand: 'Catch', aliases: ['dhaniya', 'dhania', 'coriander powder'], gst: 5 },
  { canonical: 'cumin seeds', en: 'Tata Sampann Whole Jeera', hi: 'जीरा', category: 'Spices', unit: 'g', packSize: 100, basePrice: 64, brand: 'Tata', aliases: ['jeera', 'cumin seeds'], gst: 5 },
  { canonical: 'garam masala', en: 'MDH Garam Masala', hi: 'गरम मसाला', category: 'Spices', unit: 'packet', packSize: 1, basePrice: 48, brand: 'MDH', aliases: ['garam masala'], gst: 5 },
  { canonical: 'tea leaves', en: 'Brooke Bond Red Label Tea', hi: 'चाय पत्ती', category: 'Beverages', unit: 'g', packSize: 250, basePrice: 132, brand: 'Red Label', aliases: ['chai patti', 'chai', 'tea leaves', 'tea'], gst: 5 },
  { canonical: 'instant coffee', en: 'Nescafe Classic Coffee', hi: 'कॉफी', category: 'Beverages', unit: 'g', packSize: 50, basePrice: 175, brand: 'Nescafe', aliases: ['coffee', 'instant coffee'], gst: 18 },
  { canonical: 'biscuits', en: 'Parle-G Gold Biscuits', hi: 'पारले-जी बिस्कुट', category: 'Snacks & Bakery', unit: 'packet', packSize: 1, basePrice: 10, brand: 'Parle-G', aliases: ['biscuit', 'biscuits', 'biskut', 'parle-g'], gst: 18 },
  { canonical: 'butter biscuits', en: 'Britannia Good Day Cashew', hi: 'गुड डे बिस्कुट', category: 'Snacks & Bakery', unit: 'packet', packSize: 1, basePrice: 25, brand: 'Britannia', aliases: ['good day', 'biscuits'], gst: 18 },
  { canonical: 'instant noodles', en: 'Maggi 2-Minute Masala Noodles', hi: 'मैगी नूडल्स', category: 'Snacks & Bakery', unit: 'packet', packSize: 1, basePrice: 14, brand: 'Maggi', aliases: ['maggi', 'noodles', 'instant noodles'], gst: 12 },
  { canonical: 'bread', en: 'Britannia Whole Wheat Bread', hi: 'ब्रेड', category: 'Snacks & Bakery', unit: 'packet', packSize: 1, basePrice: 45, brand: 'Britannia', aliases: ['bread', 'brown bread', 'pav'], gst: 0 },
  { canonical: 'namkeen', en: 'Haldiram Aloo Bhujia', hi: 'नमकीन / भुजिया', category: 'Snacks & Bakery', unit: 'packet', packSize: 1, basePrice: 55, brand: 'Haldiram', aliases: ['namkeen', 'bhujia', 'bhujiya'], gst: 12 },
  { canonical: 'soya chunks', en: 'Nutrela Soya Chunks', hi: 'सोया बड़ी', category: 'Snacks & Bakery', unit: 'packet', packSize: 1, basePrice: 52, brand: 'Nutrela', aliases: ['soya chunks', 'nutrela', 'soya'], gst: 12 },
  { canonical: 'tomato ketchup', en: 'Kissan Fresh Tomato Ketchup', hi: 'टमाटर केचप', category: 'Condiments', unit: 'bottle', packSize: 1, basePrice: 125, brand: 'Kissan', aliases: ['tomato ketchup', 'sauce', 'ketchup'], gst: 12 },
  { canonical: 'mixed fruit jam', en: 'Kissan Mixed Fruit Jam', hi: 'जैम', category: 'Condiments', unit: 'bottle', packSize: 1, basePrice: 145, brand: 'Kissan', aliases: ['jam', 'fruit jam'], gst: 12 },
  { canonical: 'potato', en: 'Fresh Pahadi Potato', hi: 'आलू', category: 'Fruits & Vegetables', unit: 'kg', packSize: 1, basePrice: 34, brand: 'Local Farm', aliases: ['aloo', 'alu', 'potato'], gst: 0 },
  { canonical: 'onion', en: 'Fresh Nashik Red Onion', hi: 'प्याज', category: 'Fruits & Vegetables', unit: 'kg', packSize: 1, basePrice: 42, brand: 'Local Farm', aliases: ['pyaz', 'pyaaz', 'onion'], gst: 0 },
  { canonical: 'tomato', en: 'Fresh Hybrid Tomato', hi: 'टमाटर', category: 'Fruits & Vegetables', unit: 'kg', packSize: 1, basePrice: 48, brand: 'Local Farm', aliases: ['tamatar', 'tomato'], gst: 0 },
  { canonical: 'ginger', en: 'Fresh Ginger (Adrak)', hi: 'अदरक', category: 'Fruits & Vegetables', unit: 'g', packSize: 250, basePrice: 38, brand: 'Local Farm', aliases: ['adrak', 'ginger'], gst: 0 },
  { canonical: 'garlic', en: 'Fresh Garlic (Lehsun)', hi: 'लहसुन', category: 'Fruits & Vegetables', unit: 'g', packSize: 250, basePrice: 45, brand: 'Local Farm', aliases: ['lehsun', 'lahsun', 'garlic'], gst: 0 },
  { canonical: 'banana', en: 'Fresh Robusta Banana', hi: 'केला', category: 'Fruits & Vegetables', unit: 'dozen', packSize: 1, basePrice: 60, brand: 'Local Farm', aliases: ['kela', 'banana'], gst: 0 },
  { canonical: 'apple', en: 'Shimla Royal Apple', hi: 'सेब', category: 'Fruits & Vegetables', unit: 'kg', packSize: 1, basePrice: 165, brand: 'Local Farm', aliases: ['seb', 'apple'], gst: 0 },
  { canonical: 'bath soap', en: 'Dettol Original Bath Soap', hi: 'नहाने का साबुन', category: 'Personal & Home Care', unit: 'piece', packSize: 1, basePrice: 38, brand: 'Dettol', aliases: ['sabun', 'soap', 'bath soap'], gst: 18 },
  { canonical: 'detergent powder', en: 'Surf Excel Easy Wash', hi: 'सर्फ पाउडर', category: 'Personal & Home Care', unit: 'kg', packSize: 1, basePrice: 132, brand: 'Surf Excel', aliases: ['detergent', 'surf', 'detergent powder', 'washing powder'], gst: 18 },
  { canonical: 'dishwash bar', en: 'Vim Dishwash Bar', hi: 'बर्तन साबुन (विम)', category: 'Personal & Home Care', unit: 'piece', packSize: 1, basePrice: 20, brand: 'Vim', aliases: ['dishwash', 'vim', 'bartan sabun'], gst: 18 },
  { canonical: 'toothpaste', en: 'Colgate Strong Teeth Paste', hi: 'कोलगेट टूथपेस्ट', category: 'Personal & Home Care', unit: 'piece', packSize: 1, basePrice: 68, brand: 'Colgate', aliases: ['toothpaste', 'colgate', 'paste'], gst: 18 },
  { canonical: 'shampoo', en: 'Clinic Plus Strong Shampoo', hi: 'शैम्पू', category: 'Personal & Home Care', unit: 'bottle', packSize: 1, basePrice: 115, brand: 'Clinic Plus', aliases: ['shampoo'], gst: 18 },
  { canonical: 'incense sticks', en: 'Mangaldeep Sandal Agarbatti', hi: 'अगरबत्ती', category: 'Pooja & Misc', unit: 'packet', packSize: 1, basePrice: 25, brand: 'Mangaldeep', aliases: ['agarbatti', 'incense sticks'], gst: 5 },
  { canonical: 'matchbox', en: 'Ship Safety Matchbox (Pack of 5)', hi: 'माचिस', category: 'Pooja & Misc', unit: 'packet', packSize: 1, basePrice: 15, brand: 'Ship', aliases: ['matchbox', 'machis'], gst: 12 },
  { canonical: 'papad (ghar ka papad)', en: 'Shanta Ben Moong Papad', hi: 'घर का मूंग पापड़', category: 'Snacks & Bakery', unit: 'packet', packSize: 1, basePrice: 60, brand: 'Griha Udyog', aliases: ['papad', 'papads', 'ghar ka papad', 'moong papad'], gst: 5 },
];

export const SAMPLE_VOICE_SENTENCES = [
  {
    label: 'Hinglish Weekly Ration',
    language: 'hi-en',
    text: '2 kilo aata, 1 litre tel, paanch sau gram cheeni aur 6 ande chahiye',
  },
  {
    label: 'Hindi Breakfast & Chai',
    language: 'hi',
    text: 'एक लीटर दूध, 2 पैकेट ब्रेड, 250 ग्राम चाय पत्ती और 100 ग्राम मक्खन',
  },
  {
    label: 'Branded Hinglish Quick Order',
    language: 'hi-en',
    text: 'Ek packet Tata namak, aadha kilo toor dal, 2 packet Maggi aur 1 kilo Surf Excel',
  },
  {
    label: 'Budget Mode Example',
    language: 'hi-en',
    text: 'Rs 1500 mein mahine ka rashan',
  },
];

export function seedDatabase(db: DatabaseSync = getDb()): void {
  // Deterministic UUIDs for predictable demo experience (2 buyers, 4 shopkeepers, 1 admin)
  const customerId = '11111111-1111-4111-8111-111111111101';
  const buyer2Id = '11111111-1111-4111-8111-111111111102';
  const shopkeeper1Id = '22222222-2222-4222-8222-222222222201';
  const shopkeeper2Id = '22222222-2222-4222-8222-222222222202';
  const shopkeeper3Id = '22222222-2222-4222-8222-222222222203';
  const shopkeeper4Id = '22222222-2222-4222-8222-222222222204';
  const adminId = '33333333-3333-4333-8333-333333333301';

  const demoPwHash = hashPassword('password123');
  const insertUser = db.prepare(
    'INSERT OR IGNORE INTO users (id, phone, email, password_hash, name, role, preferred_language) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertUser.run(customerId, '+919876543210', 'priya@voicekirana.in', demoPwHash, 'Priya Verma', 'buyer', 'hi-en');
  insertUser.run(buyer2Id, '+919876500002', 'amit@voicekirana.in', demoPwHash, 'Amit Kulkarni', 'buyer', 'hi');
  insertUser.run(shopkeeper1Id, '+919811111111', 'gupta@voicekirana.in', demoPwHash, 'Ramesh Gupta', 'shopkeeper', 'hi');
  insertUser.run(shopkeeper2Id, '+919822222222', 'bansal@voicekirana.in', demoPwHash, 'Suresh Bansal', 'shopkeeper', 'hi-en');
  insertUser.run(shopkeeper3Id, '+919833333333', 'azad@voicekirana.in', demoPwHash, 'Imran Khan', 'shopkeeper', 'hi-en');
  insertUser.run(shopkeeper4Id, '+919844444444', 'meena@voicekirana.in', demoPwHash, 'Meena Devi', 'shopkeeper', 'hi');
  insertUser.run(adminId, '+919999999999', 'admin@voicekirana.in', demoPwHash, 'Platform Admin', 'admin', 'en');

  // Buyer profiles & default addresses
  const insertAddress = db.prepare(
    'INSERT OR IGNORE INTO addresses (id, user_id, label, address_line, landmark, lat, lng, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
  );
  insertAddress.run(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    customerId,
    'Home',
    'B-42, Lajpat Nagar II, New Delhi',
    'Near Central Market Park',
    28.5677,
    77.2433
  );
  insertAddress.run(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
    buyer2Id,
    'Home',
    '19, Amar Colony Market, New Delhi',
    'Opposite Mother Dairy Booth',
    28.5621,
    77.2481
  );

  const insertBuyerProfile = db.prepare(
    'INSERT OR IGNORE INTO buyer_profiles (user_id, default_address_line, landmark, lat, lng) VALUES (?, ?, ?, ?, ?)'
  );
  insertBuyerProfile.run(customerId, 'B-42, Lajpat Nagar II, New Delhi', 'Near Central Market Park', 28.5677, 77.2433);
  insertBuyerProfile.run(buyer2Id, '19, Amar Colony Market, New Delhi', 'Opposite Mother Dairy Booth', 28.5621, 77.2481);

  const stores = [
    {
      id: 'ssssssss-ssss-4sss-8sss-sssssssssss1',
      ownerId: shopkeeper1Id,
      name: 'Gupta Kirana & General Store',
      address: 'Shop 14, Block C Market, Lajpat Nagar II',
      phone: '+919811111111',
      lat: 28.5692,
      lng: 77.2451,
      hours: '07:00 - 22:30',
      deliveryAvailable: 1,
      pickupAvailable: 1,
      radiusKm: 3.5,
      fee: 15,
      minOrder: 100,
      langs: '["hi","en","hi-en"]',
      rating: 4.8,
      totalRatings: 214,
      approval: 'approved',
      priceFactor: 1.0,
    },
    {
      id: 'ssssssss-ssss-4sss-8sss-sssssssssss2',
      ownerId: shopkeeper2Id,
      name: 'Bansal Super Kirana Mart',
      address: 'E-9, Amar Colony Main Road, New Delhi',
      phone: '+919822222222',
      lat: 28.5615,
      lng: 77.2495,
      hours: '08:00 - 23:00',
      deliveryAvailable: 1,
      pickupAvailable: 1,
      radiusKm: 4.0,
      fee: 20,
      minOrder: 150,
      langs: '["hi","en","hi-en","pa"]',
      rating: 4.6,
      totalRatings: 162,
      approval: 'approved',
      priceFactor: 0.96, // slightly cheaper!
    },
    {
      id: 'ssssssss-ssss-4sss-8sss-sssssssssss3',
      ownerId: shopkeeper3Id,
      name: 'Azad Fresh Provision Store',
      address: '21, Garhi Main Bazaar, East of Kailash',
      phone: '+919833333333',
      lat: 28.5562,
      lng: 77.2512,
      hours: '06:30 - 22:00',
      deliveryAvailable: 1,
      pickupAvailable: 1,
      radiusKm: 3.0,
      fee: 10,
      minOrder: 80,
      langs: '["hi","ur","en","hi-en"]',
      rating: 4.7,
      totalRatings: 98,
      approval: 'approved',
      priceFactor: 1.03,
    },
    {
      id: 'ssssssss-ssss-4sss-8sss-sssssssssss4',
      ownerId: shopkeeper4Id,
      name: 'Shanti Nagar Fresh Kirana (Pending)',
      address: 'Plot 7, Shanti Market, South Extension',
      phone: '+919844444444',
      lat: 28.5731,
      lng: 77.2241,
      hours: '07:30 - 21:30',
      deliveryAvailable: 1,
      pickupAvailable: 1,
      radiusKm: 2.5,
      fee: 20,
      minOrder: 100,
      langs: '["hi","hi-en"]',
      rating: 4.5,
      totalRatings: 12,
      approval: 'pending',
      priceFactor: 1.0,
    },
  ];

  const insertStore = db.prepare(`
    INSERT OR IGNORE INTO stores (
      id, owner_id, name, address, phone, lat, lng, opening_hours,
      is_open, delivery_available, pickup_available, delivery_radius_km,
      delivery_fee, min_order_amount, languages_json, rating, total_ratings, approval_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const s of stores) {
    insertStore.run(
      s.id,
      s.ownerId,
      s.name,
      s.address,
      s.phone,
      s.lat,
      s.lng,
      s.hours,
      s.deliveryAvailable,
      s.pickupAvailable,
      s.radiusKm,
      s.fee,
      s.minOrder,
      s.langs,
      s.rating,
      s.totalRatings,
      s.approval
    );

    db.prepare(
      'INSERT OR IGNORE INTO shopkeeper_profiles (user_id, store_id, gst_number, verification_status) VALUES (?, ?, ?, ?)'
    ).run(
      s.ownerId,
      s.id,
      s.approval === 'approved' ? `07AABCU9603R1Z${s.ownerId.slice(-1)}` : null,
      s.approval === 'pending' ? 'pending_verification' : s.approval
    );
  }

  // Insert 52 catalog products
  const insertCatalog = db.prepare(`
    INSERT OR IGNORE INTO products_catalog (
      id, canonical_name, display_name_en, display_name_hi, category,
      default_unit, aliases_json, keywords_text, gst_rate
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const catalogIds = new Map<string, string>();
  CATALOG_PRODUCTS.forEach((p, idx) => {
    const id = `cccccccc-cccc-4ccc-8ccc-${String(idx + 1).padStart(12, '0')}`;
    catalogIds.set(p.canonical, id);
    insertCatalog.run(
      id,
      p.canonical,
      p.en,
      p.hi,
      p.category,
      p.unit,
      JSON.stringify(p.aliases),
      `${p.canonical} ${p.en} ${p.brand} ${p.aliases.join(' ')}`,
      p.gst
    );
  });

  // Populate ~50 products for each of the 3 approved stores (plus alternate brands for out-of-stock testing)
  const existingInvCount = (db.prepare('SELECT COUNT(*) AS cnt FROM store_inventory').get() as { cnt: number }).cnt;
  if (existingInvCount === 0) {
    const insertInv = db.prepare(`
      INSERT INTO store_inventory (
        id, store_id, product_id, sku_name, brand, category, pack_size, unit, price, stock_qty, in_stock, aliases_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stores.slice(0, 3).forEach((store, storeIdx) => {
      CATALOG_PRODUCTS.forEach((p, prodIdx) => {
        const price = Math.max(5, Math.round(p.basePrice * store.priceFactor));
        let stockQty = 25 + ((prodIdx * 7 + storeIdx * 5) % 40);
        let inStock = 1;

        // Intentional realistic stock differences across stores for demoing comparison & alternatives:
        // Store 1 (Gupta): Eggs only 4 left (partial for "6 ande"), Sugar out of stock? No, keep Store 1 mostly full,
        // Store 2 (Bansal): Wheat flour (aata) out of stock (with Rajdhani Chakki Atta alternative!), Sugar cheaper
        // Store 3 (Azad): Cooking oil (Fortune) out of stock (with Dhara Mustard Oil alternative!)
        if (storeIdx === 0 && p.canonical === 'eggs') {
          stockQty = 4; // partial availability when customer asks for 6!
        }
        if (storeIdx === 1 && p.canonical === 'wheat flour') {
          stockQty = 0;
          inStock = 0;
        }
        if (storeIdx === 2 && p.canonical === 'cooking oil') {
          stockQty = 0;
          inStock = 0;
        }

        insertInv.run(
          crypto.randomUUID(),
          store.id,
          catalogIds.get(p.canonical) || null,
          p.en,
          p.brand,
          p.category,
          p.packSize,
          p.unit,
          price,
          stockQty,
          inStock,
          `${p.canonical} ${p.aliases.join(' ')}`
        );
      });

      // Add 2 extra alternative-brand SKUs per store so alternatives are always rich
      insertInv.run(
        crypto.randomUUID(),
        store.id,
        catalogIds.get('wheat flour') || null,
        'Patanjali Whole Wheat Chakki Atta',
        'Patanjali',
        'Flours & Grains',
        1,
        'kg',
        42,
        18,
        1,
        'wheat flour aata atta chakki atta'
      );
      insertInv.run(
        crypto.randomUUID(),
        store.id,
        catalogIds.get('cooking oil') || null,
        'Saffola Gold Blended Oil',
        'Saffola',
        'Oils & Ghee',
        1,
        'litre',
        168,
        15,
        1,
        'cooking oil tel refined oil'
      );
    });
  }

  // Seed one completed historical order so "Repeat Order" and "Demand Insights" work out of the box
  const existingOrders = (db.prepare('SELECT COUNT(*) AS cnt FROM orders').get() as { cnt: number }).cnt;
  if (existingOrders === 0) {
    const pastOrderId = 'oooooooo-oooo-4ooo-8ooo-ooooooooooo1';
    db.prepare(`
      INSERT INTO orders (
        id, order_number, customer_id, store_id, status, fulfillment_type,
        delivery_address, subtotal, tax_amount, delivery_fee, final_total,
        bill_confirmed, payment_status, payment_method, created_at
      ) VALUES (?, 'VK-2610042', ?, ?, 'completed', 'delivery',
        'B-42, Lajpat Nagar II, New Delhi', 362, 9.05, 15, 386.05,
        1, 'paid', 'upi', datetime('now', '-2 days'))
    `).run(pastOrderId, customerId, stores[0].id);

    const insertPastItem = db.prepare(`
      INSERT INTO order_items (id, order_id, item_name, requested_qty, confirmed_qty, unit, unit_price, line_total, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'available')
    `);
    insertPastItem.run(crypto.randomUUID(), pastOrderId, 'Aashirvaad Shudh Chakki Atta', 2, 2, 'kg', 46, 92);
    insertPastItem.run(crypto.randomUUID(), pastOrderId, 'Fortune Sunlite Refined Oil', 1, 1, 'litre', 145, 145);
    insertPastItem.run(crypto.randomUUID(), pastOrderId, 'Tata Iodized Salt', 1, 1, 'packet', 28, 28);
    insertPastItem.run(crypto.randomUUID(), pastOrderId, 'Farm Fresh White Eggs', 6, 6, 'piece', 8, 48);
    insertPastItem.run(crypto.randomUUID(), pastOrderId, 'Uttam Sulphurless Sugar', 1, 1, 'g', 49, 49);

    const insertDemand = db.prepare(`
      INSERT INTO demand_events (id, store_id, product_name_normalized, was_out_of_stock, quantity, created_at)
      VALUES (?, ?, ?, ?, ?, datetime('now', '-1 days'))
    `);
    insertDemand.run(crypto.randomUUID(), stores[0].id, 'wheat flour', 0, 2);
    insertDemand.run(crypto.randomUUID(), stores[0].id, 'cooking oil', 0, 1);
    insertDemand.run(crypto.randomUUID(), stores[0].id, 'amul ice cream', 1, 1);
    insertDemand.run(crypto.randomUUID(), stores[0].id, 'amul ice cream', 1, 2);
    insertDemand.run(crypto.randomUUID(), stores[0].id, 'brown rice', 1, 1);

    // Seed Demo Customer Udhaar
    const insertCustomerUdhaar = db.prepare(`
      INSERT OR REPLACE INTO customer_udhaar (id, store_id, customer_id, balance, credit_limit, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertCustomerUdhaar.run('uuuuuuuu-uuuu-4uuu-8uuu-uuuuuuuuuu01', stores[0].id, customerId, 450.0, 5000.0, 'Regular neighborhood customer');
    insertCustomerUdhaar.run('uuuuuuuu-uuuu-4uuu-8uuu-uuuuuuuuuu02', stores[0].id, buyer2Id, 820.0, 5000.0, 'Monthly ration credit');

    // Seed Demo Suppliers for Gupta Kirana
    const insertSupplier = db.prepare(`
      INSERT OR REPLACE INTO suppliers (id, store_id, supplier_code, name, phone, contact_person, category, balance)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const sup1Id = 'sssssupp-1111-4sss-8sss-ssssssssss01';
    const sup2Id = 'sssssupp-2222-4sss-8sss-ssssssssss02';
    const sup3Id = 'sssssupp-3333-4sss-8sss-ssssssssss03';
    insertSupplier.run(sup1Id, stores[0].id, 'SUP-101', 'Amul Dairy & Ice Cream Agency', '+919871100101', 'Manoj Sharma', 'Dairy & Cold Storage', 3200.0);
    insertSupplier.run(sup2Id, stores[0].id, 'SUP-102', 'Aashirvaad & ITC Staples Hub', '+919871100102', 'Rajesh Khandelwal', 'Flours & Grains Wholesaler', 5800.0);
    insertSupplier.run(sup3Id, stores[0].id, 'SUP-103', 'Fortune Oil & Spices Depot', '+919871100103', 'Satish Verma', 'Edible Oils & Condiments', 1500.0);

    const insertUdhaarTx = db.prepare(`
      INSERT OR REPLACE INTO udhaar_transactions (id, store_id, party_type, party_id, type, amount, balance_before, balance_after, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertUdhaarTx.run(crypto.randomUUID(), stores[0].id, 'customer', customerId, 'credit_added', 450.0, 0.0, 450.0, 'Pending grocery credit from previous week');
    insertUdhaarTx.run(crypto.randomUUID(), stores[0].id, 'customer', buyer2Id, 'credit_added', 820.0, 0.0, 820.0, 'Monthly ration partial balance');
    insertUdhaarTx.run(crypto.randomUUID(), stores[0].id, 'supplier', sup1Id, 'supply_received', 3200.0, 0.0, 3200.0, 'Delivered 120 Milk packets & Paneer on credit');
    insertUdhaarTx.run(crypto.randomUUID(), stores[0].id, 'supplier', sup2Id, 'supply_received', 5800.0, 0.0, 5800.0, 'Delivered 25 bags Aashirvaad Atta on credit');
    insertUdhaarTx.run(crypto.randomUUID(), stores[0].id, 'supplier', sup3Id, 'supply_received', 1500.0, 0.0, 1500.0, 'Delivered 2 tins Fortune Sunflower oil on credit');
  }

  // Seed Griha Udyog (Home Papad Makers & Listings)
  seedGrihaUdyog(db);
}

export function seedGrihaUdyog(db: DatabaseSync = getDb()): void {
  try {
    const makerCount = (db.prepare('SELECT COUNT(*) AS cnt FROM griha_udyog_makers').get() as { cnt: number }).cnt;
    if (makerCount > 0) return;
  } catch {
    return;
  }

  const insertMaker = db.prepare(`
    INSERT OR REPLACE INTO griha_udyog_makers (
      id, name, contact_person, phone, address, locality, story, years_active, avatar_emoji, rating, total_orders, total_earnings
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertListing = db.prepare(`
    INSERT OR REPLACE INTO papad_listings (
      id, maker_id, title, variety, description, ingredients, pack_weight_g, retail_price, wholesale_price, min_wholesale_qty, stock_qty, badge
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Maker 1: Shanta Ben
  const m1Id = 'griha-maker-001-shanta-ben-papad';
  insertMaker.run(
    m1Id,
    'Shanta Ben Griha Udyog (शान्ता बेन)',
    'Shanta Ben Patel',
    '+919811223301',
    'House 44, Gali 2, Amar Colony, New Delhi',
    'Amar Colony, Lajpat Nagar',
    'Low-income mother supporting her family for 14 years. Handcrafts pure Moong Dal & Hing papads using traditional rooftop sun-drying without machines.',
    14,
    '👵',
    4.9,
    184,
    34200.0
  );

  insertListing.run(
    'papad-list-001',
    m1Id,
    'Traditional Gujarati Moong Dal Papad',
    'moong',
    'Thin, crispy handmade sun-dried moong dal papad with authentic Asafoetida (Hing) & crushed black pepper.',
    'Moong dal flour, Urad dal flour, Asafoetida, Black Pepper, Salt, Edible Vegetable Oil',
    200,
    60,
    42,
    20,
    150,
    '100% Homemade · Traditional Sun-Dried'
  );

  insertListing.run(
    'papad-list-002',
    m1Id,
    'Spicy Urad Kali Mirch Special Papad',
    'urad_kali_mirch',
    'Crisp and peppery rolled papads made strictly using hand rolling pin (belan). Perfect for roasting or frying.',
    'Urad dal, Coarsely crushed Black Pepper, Cumin, Rock Salt, Hing',
    200,
    65,
    45,
    20,
    120,
    'Hand-Rolled · Zero Preservatives'
  );

  // Maker 2: Sunita Devi
  const m2Id = 'griha-maker-002-sunita-devi';
  insertMaker.run(
    m2Id,
    'Sunita Devi Homemade Papads (सुनीता देवी)',
    'Sunita Devi',
    '+919811223302',
    'Quarter 12, Block C, Lajpat Nagar II, New Delhi',
    'Lajpat Nagar II',
    'Mother of 3 children. Started her cottage venture to finance her children’s schooling. Renowned in the neighbourhood for spicy Rajasthani Bikaneri chana masala and garlic papad.',
    8,
    '🧕',
    4.8,
    142,
    26800.0
  );

  insertListing.run(
    'papad-list-003',
    m2Id,
    'Bikaneri Chana Masala Papad',
    'chana_masala',
    'Authentic Rajasthani recipe with roasted spices and pungent Hing. Crunchy and flavorful.',
    'Chana dal flour, Moong dal, Ajwain, Red chilli flakes, Cumin seeds, Sea salt',
    250,
    70,
    48,
    20,
    100,
    'Authentic Bikaneri Recipe'
  );

  insertListing.run(
    'papad-list-004',
    m2Id,
    'Desi Lahsun (Garlic) Masala Papad',
    'garlic_masala',
    'Freshly ground desi garlic blended into slow-kneaded dough. Unmatched aroma and zest.',
    'Urad flour, Fresh Garlic paste, Red chilli, Hing, Cumin, Salt',
    200,
    65,
    44,
    20,
    90,
    'Fresh Desi Lahsun · Handcrafted'
  );

  // Maker 3: Radhika Bachat Gat
  const m3Id = 'griha-maker-003-radhika-shg';
  insertMaker.run(
    m3Id,
    'Radhika Mahila Bachat Gat (महिला बचत गट)',
    'Radhika Sharma & 5 Homemakers',
    '+919811223303',
    'Gali 7, Kotla Mubarakpur, New Delhi',
    'Kotla Mubarakpur',
    'Self-help collective of 6 neighborhood women working cooperatively for financial independence and dignity. Specializing in traditional steamed and sun-dried Rice Khichiya papads.',
    5,
    '👩‍🍳',
    5.0,
    96,
    19500.0
  );

  insertListing.run(
    'papad-list-005',
    m3Id,
    'Rajasthani Chawal Khichiya Papad (खिचिया)',
    'rice_khichiya',
    'Steam-cooked rice dough spiced with green chillies, cumin and papad khar, sun-dried into large puffy crisps.',
    'Rice flour, Green chillies, Cumin, Papad Khar, Sesame seeds, Salt',
    300,
    75,
    52,
    15,
    110,
    'Heritage Khichiya · High Puff'
  );

  insertListing.run(
    'papad-list-006',
    m3Id,
    'Methi & Jeera Crispy Papad',
    'methi',
    'Digestive and wholesome papad infused with fresh fenugreek leaves (methi) and whole roasted jeera.',
    'Moong & Urad flour, Dried Kasuri Methi, Roasted Cumin, Black Salt',
    200,
    60,
    40,
    20,
    80,
    'Digestive & Crunchy'
  );
}

export function seedDatabaseIfEmpty(db: DatabaseSync = getDb()): void {
  const userCount = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }).cnt;
  if (userCount === 0) {
    seedDatabase(db);
  } else {
    seedGrihaUdyog(db);
  }
}

if (process.argv[1] && process.argv[1].endsWith('seed.ts')) {
  runMigrations();
  seedDatabase();
  console.log('Seeded Voice Kirana demo database (3 approved stores + 1 pending, ~52 SKUs each, sample order).');
}
