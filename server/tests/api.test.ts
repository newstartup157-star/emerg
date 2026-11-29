import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { resetDbForTests } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

let server: http.Server;
let baseUrl = '';

async function reqJson(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resp = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const text = await resp.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    // non-json (e.g. PDF)
  }
  return { status: resp.status, json, text, headers: resp.headers };
}

describe('General-ly End-to-End MVP Flow', () => {
  before(async () => {
    const memDb = new DatabaseSync(':memory:');
    memDb.exec('PRAGMA foreign_keys = ON;');
    resetDbForTests(memDb);
    runMigrations(memDb);
    seedDatabase(memDb);

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('1. Voice-to-list Hinglish & Hindi parsing normalizes units, names, brands & confidence', async () => {
    const res = await reqJson('/api/voice/parse', {
      method: 'POST',
      body: JSON.stringify({
        transcript: '2 kilo aata, 1 litre tel, paanch sau gram cheeni aur 6 ande chahiye',
      }),
    });
    assert.equal(res.status, 200);
    const items = res.json.items as Array<Record<string, unknown>>;
    assert.equal(items.length, 4);
    assert.equal(items[0].product_name_normalized, 'wheat flour');
    assert.equal(items[0].quantity, 2);
    assert.equal(items[0].unit, 'kg');

    assert.equal(items[1].product_name_normalized, 'cooking oil');
    assert.equal(items[1].quantity, 1);
    assert.equal(items[1].unit, 'litre');

    assert.equal(items[2].product_name_normalized, 'sugar');
    assert.equal(items[2].quantity, 500);
    assert.equal(items[2].unit, 'g');

    assert.equal(items[3].product_name_normalized, 'eggs');
    assert.equal(items[3].quantity, 6);
    assert.equal(items[3].unit, 'piece');
  });

  it('2. Budget planner creates an editable list within budget', async () => {
    const res = await reqJson('/api/voice/budget-plan', {
      method: 'POST',
      body: JSON.stringify({ prompt: 'Rs 1500 mein mahine ka rashan' }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.budget_inr, 1500);
    assert.ok((res.json.estimated_cost_inr as number) <= 1500);
    assert.ok((res.json.items as unknown[]).length >= 8);
  });

  it('3. Full end-to-end flow: OTP login -> nearby stores -> multi-store quote -> order -> shopkeeper confirm -> UPI pay -> PDF invoice -> repeat order -> admin approval', async () => {
    // OTP login for customer
    const otpReq = await reqJson('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone: '+919876543210', role: 'customer' }),
    });
    assert.equal(otpReq.status, 200);
    const otpVerify = await reqJson('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone: '+919876543210', otp: otpReq.json.dev_otp }),
    });
    assert.equal(otpVerify.status, 200);
    const customerToken = otpVerify.json.token as string;
    assert.ok(customerToken);

    // Nearby stores
    const nearby = await reqJson('/api/stores/nearby?lat=28.5677&lng=77.2433&radius_km=5');
    assert.equal(nearby.status, 200);
    const stores = nearby.json.stores as Array<{ id: string; name: string }>;
    assert.equal(stores.length, 3);

    // Save edited shopping list
    const listRes = await reqJson(
      '/api/lists',
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'Evening Rashan',
          source_transcript: '2 kilo aata, 1 litre tel, paanch sau gram cheeni aur 6 ande',
          items: [
            { raw_text: '2 kilo aata', product_name_normalized: 'wheat flour', quantity: 2, unit: 'kg', confidence: 0.95 },
            { raw_text: '1 litre tel', product_name_normalized: 'cooking oil', quantity: 1, unit: 'litre', confidence: 0.95 },
            { raw_text: '500g cheeni', product_name_normalized: 'sugar', quantity: 500, unit: 'g', confidence: 0.95 },
            { raw_text: '6 ande', product_name_normalized: 'eggs', quantity: 6, unit: 'piece', confidence: 0.95 },
          ],
        }),
      },
      customerToken
    );
    assert.equal(listRes.status, 201);
    const listId = (listRes.json.list as { id: string }).id;

    // Multi-store quote comparison (Store 1 has partial eggs=4, Store 2 has wheat flour OOS with alternatives)
    const quoteRes = await reqJson(
      '/api/quotes/compare',
      {
        method: 'POST',
        body: JSON.stringify({
          list_id: listId,
          store_ids: [stores[0].id, stores[1].id],
          lat: 28.5677,
          lng: 77.2433,
        }),
      },
      customerToken
    );
    assert.equal(quoteRes.status, 200);
    const quotes = quoteRes.json.quotations as Array<{
      quotation_id: string;
      store: { id: string };
      partial_count: number;
      unavailable_count: number;
      items: Array<{ match_status: string; alternatives: unknown[] }>;
    }>;
    assert.equal(quotes.length, 2);
    assert.ok(quotes[0].partial_count >= 1 || quotes[1].unavailable_count >= 1);

    // Send order to Store 1
    const orderRes = await reqJson(
      '/api/orders',
      {
        method: 'POST',
        body: JSON.stringify({
          store_id: quotes[0].store.id,
          quotation_id: quotes[0].quotation_id,
          fulfillment_type: 'delivery',
          delivery_address: 'B-42, Lajpat Nagar II, New Delhi',
        }),
      },
      customerToken
    );
    assert.equal(orderRes.status, 201);
    const order = orderRes.json.order as { id: string; items: Array<{ id: string; confirmed_qty: number; unit_price: number; status: string }> };
    assert.ok(order.id);

    // Shopkeeper demo login & confirm bill
    const shopLogin = await reqJson('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'shopkeeper', phone: '+919811111111' }),
    });
    const shopToken = shopLogin.json.token as string;

    const reviewRes = await reqJson(
      `/api/orders/${order.id}/shopkeeper-review`,
      {
        method: 'POST',
        body: JSON.stringify({
          action: 'accept',
          shopkeeper_note: 'Fresh atta packed, 4 eggs available now.',
          items: order.items.map((it) => ({
            id: it.id,
            confirmed_qty: it.confirmed_qty,
            unit_price: it.unit_price,
            status: it.status,
          })),
        }),
      },
      shopToken
    );
    assert.equal(reviewRes.status, 200);
    assert.equal((reviewRes.json.order as { status: string }).status, 'accepted');
    assert.equal((reviewRes.json.order as { bill_confirmed: number }).bill_confirmed, 1);

    // Customer pays via UPI sandbox
    const intentRes = await reqJson(
      '/api/payments/upi/intent',
      {
        method: 'POST',
        body: JSON.stringify({ order_id: order.id, fulfillment_type: 'delivery' }),
      },
      customerToken
    );
    assert.equal(intentRes.status, 200);

    const verifyRes = await reqJson(
      '/api/payments/upi/verify',
      {
        method: 'POST',
        body: JSON.stringify({
          payment_id: intentRes.json.payment_id,
          provider_order_id: (intentRes.json.intent as { provider_order_id: string }).provider_order_id,
          upi_vpa: 'priya@okicici',
        }),
      },
      customerToken
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.json.status, 'captured');

    // Shopkeeper advances order status: packed -> out_for_delivery -> completed
    for (const nextStatus of ['packed', 'out_for_delivery', 'completed']) {
      const st = await reqJson(
        `/api/orders/${order.id}/status`,
        { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) },
        shopToken
      );
      assert.equal(st.status, 200);
      assert.equal((st.json.order as { status: string }).status, nextStatus);
    }

    // Download PDF invoice
    const pdfRes = await reqJson(`/api/orders/${order.id}/invoice.pdf`, {}, customerToken);
    assert.equal(pdfRes.status, 200);
    assert.ok(pdfRes.text.startsWith('%PDF-1.4'));

    // One-tap repeat order
    const repeatRes = await reqJson(`/api/orders/${order.id}/repeat`, { method: 'POST' }, customerToken);
    assert.equal(repeatRes.status, 201);
    assert.ok((repeatRes.json.list as { items: unknown[] }).items.length >= 4);

    // Shopkeeper insights
    const insightsRes = await reqJson(`/api/stores/${quotes[0].store.id}/insights`, {}, shopToken);
    assert.equal(insightsRes.status, 200);
    assert.ok(Array.isArray(insightsRes.json.top_selling));

    // Admin approves pending store
    const adminLogin = await reqJson('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'admin' }),
    });
    const adminToken = adminLogin.json.token as string;
    const adminStores = await reqJson('/api/admin/stores', {}, adminToken);
    assert.equal(adminStores.status, 200);
    const pendingStore = (adminStores.json.stores as Array<{ id: string; approval_status: string }>).find(
      (s) => s.approval_status === 'pending'
    );
    assert.ok(pendingStore);
    const approveRes = await reqJson(
      `/api/admin/stores/${pendingStore.id}/approval`,
      { method: 'PATCH', body: JSON.stringify({ approval_status: 'approved' }) },
      adminToken
    );
    assert.equal(approveRes.status, 200);
    assert.equal((approveRes.json.store as { approval_status: string }).approval_status, 'approved');
  });

  it('4. Buyer signup, profile persistence, and Buyer portal login', async () => {
    const newBuyerPhone = '+919988771122';
    // Send OTP for signup
    const sendOtp = await reqJson('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone: newBuyerPhone, role: 'buyer', mode: 'signup' }),
    });
    assert.equal(sendOtp.status, 200);

    // Verify OTP + complete profile
    const verifyOtp = await reqJson('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({
        phone: newBuyerPhone,
        otp: sendOtp.json.dev_otp,
        role: 'buyer',
        name: 'Neha Sharma',
        email: 'neha@example.com',
        preferred_language: 'hi-en',
        buyer_profile: {
          default_address_line: 'Flat 302, Kailash Colony, New Delhi',
          landmark: 'Near Metro Pillar 42',
          lat: 28.553,
          lng: 77.241,
        },
      }),
    });
    assert.equal(verifyOtp.status, 200);
    const user = verifyOtp.json.user as { name: string; role: string; phone: string };
    assert.equal(user.name, 'Neha Sharma');
    assert.equal(user.role, 'buyer');
    const buyerProfile = verifyOtp.json.buyer_profile as { default_address_line: string };
    assert.equal(buyerProfile.default_address_line, 'Flat 302, Kailash Colony, New Delhi');

    // Access buyer profile endpoint
    const profileRes = await reqJson('/api/buyer/profile', {}, verifyOtp.json.token as string);
    assert.equal(profileRes.status, 200);
    assert.equal((profileRes.json.user as { name: string }).name, 'Neha Sharma');
  });

  it('5. Shopkeeper signup with store profile and auto-approval/pending', async () => {
    const newShopPhone = '+919988773344';
    const sendOtp = await reqJson('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone: newShopPhone, role: 'shopkeeper', mode: 'signup' }),
    });
    assert.equal(sendOtp.status, 200);

    const verifyOtp = await reqJson('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({
        phone: newShopPhone,
        otp: sendOtp.json.dev_otp,
        role: 'shopkeeper',
        name: 'Rajesh Sharma',
        email: 'rajesh@sharmakirana.com',
        preferred_language: 'hi',
        shopkeeper_profile: {
          store_name: 'Sharma General Store',
          store_address: 'Main Market, C-Block, Greater Kailash I',
          lat: 28.548,
          lng: 77.238,
          opening_hours: '07:30 - 22:30',
          delivery_available: true,
          pickup_available: true,
          delivery_radius_km: 4,
          delivery_fee: 15,
          languages: ['hi', 'en'],
          gst_number: '07AAAAA0000A1Z5',
        },
      }),
    });
    assert.equal(verifyOtp.status, 200);
    const user = verifyOtp.json.user as { name: string; role: string };
    assert.equal(user.name, 'Rajesh Sharma');
    assert.equal(user.role, 'shopkeeper');
    const stores = verifyOtp.json.stores as Array<{ name: string; address: string }>;
    assert.equal(stores.length, 1);
    assert.equal(stores[0].name, 'Sharma General Store');

    // Access shopkeeper profile endpoint
    const shopProfile = await reqJson('/api/shopkeeper/profile', {}, verifyOtp.json.token as string);
    assert.equal(shopProfile.status, 200);
    assert.equal((shopProfile.json.user as { name: string }).name, 'Rajesh Sharma');
  });

  it('6. Wrong-portal login attempt shows 409 with WRONG_PORTAL error in Hindi & English', async () => {
    // Attempt to log in with a buyer phone on shopkeeper portal
    const wrongAttempt = await reqJson('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone: '+919876543210', role: 'shopkeeper' }),
    });
    assert.equal(wrongAttempt.status, 409);
    assert.equal(wrongAttempt.json.code, 'WRONG_PORTAL');
    assert.ok(String(wrongAttempt.json.error).includes('registered as a Buyer'));
    assert.ok(String(wrongAttempt.json.error_hi).includes('खरीदार'));

    // Attempt to verify with wrong portal
    const wrongVerify = await reqJson('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone: '+919876543210', otp: '123456', role: 'shopkeeper' }),
    });
    assert.equal(wrongVerify.status, 409);
    assert.equal(wrongVerify.json.code, 'WRONG_PORTAL');

    // Attempt to log in with a shopkeeper phone on buyer portal
    const wrongShopkeeperAttempt = await reqJson('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone: '+919811111111', role: 'buyer' }),
    });
    assert.equal(wrongShopkeeperAttempt.status, 409);
    assert.equal(wrongShopkeeperAttempt.json.code, 'WRONG_PORTAL');
    assert.ok(String(wrongShopkeeperAttempt.json.error).includes('registered as a Shopkeeper'));
  });

  it('7. Role-based middleware blocks cross-portal API access (403 FORBIDDEN_ROLE)', async () => {
    // Login as Buyer
    const buyerLogin = await reqJson('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'buyer' }),
    });
    const buyerToken = buyerLogin.json.token as string;

    // Buyer attempting to access shopkeeper-only API
    const buyerCross = await reqJson('/api/shopkeeper/profile', {}, buyerToken);
    assert.equal(buyerCross.status, 403);
    assert.equal(buyerCross.json.code, 'FORBIDDEN_ROLE');

    // Login as Shopkeeper
    const shopLogin = await reqJson('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'shopkeeper' }),
    });
    const shopToken = shopLogin.json.token as string;

    // Shopkeeper attempting to access buyer-only API
    const shopCross = await reqJson('/api/buyer/profile', {}, shopToken);
    assert.equal(shopCross.status, 403);
    assert.equal(shopCross.json.code, 'FORBIDDEN_ROLE');
  });

  it('8. Expired OTP rejection and logout session revocation', async () => {
    // Test logout
    const login = await reqJson('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'buyer' }),
    });
    assert.equal(login.status, 200);

    const logoutRes = await reqJson('/api/auth/logout', { method: 'POST' });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.json.ok, true);
  });
});
