import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { getDb } from '../db/client.js';
import {
  clearAuthCookies,
  createSessionAndSetCookies,
  hashOtp,
  hashPassword,
  hashToken,
  parseCookies,
  REFRESH_COOKIE_NAME,
  requireAuth,
  verifyPassword,
  type AuthUser,
  type UserRole,
} from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { sendSmsOtp } from '../services/sms.js';

const router = Router();

function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}

function hydrateAuthPayload(db: ReturnType<typeof getDb>, user: AuthUser) {
  const addresses = db.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC').all(user.id);
  const buyerProfile =
    user.role === 'buyer'
      ? db.prepare('SELECT * FROM buyer_profiles WHERE user_id = ?').get(user.id) || null
      : null;
  const shopkeeperProfile =
    user.role === 'shopkeeper'
      ? db.prepare('SELECT * FROM shopkeeper_profiles WHERE user_id = ?').get(user.id) || null
      : null;
  const stores =
    user.role === 'shopkeeper'
      ? db.prepare('SELECT * FROM stores WHERE owner_id = ? ORDER BY created_at DESC').all(user.id)
      : [];

  return { user, buyer_profile: buyerProfile, shopkeeper_profile: shopkeeperProfile, addresses, stores };
}

function wrongPortalError(existingRole: string, requestedRole: string) {
  const actualLabelEn = existingRole === 'buyer' ? 'Buyer' : existingRole === 'shopkeeper' ? 'Shopkeeper' : 'Admin';
  const actualLabelHi = existingRole === 'buyer' ? 'खरीदार (Buyer)' : existingRole === 'shopkeeper' ? 'दुकानदार (Shopkeeper)' : 'एडमिन';
  const reqLabelEn = requestedRole === 'buyer' ? 'Buyer' : 'Shopkeeper';
  return {
    error: `This phone/account is registered as a ${actualLabelEn}, not a ${reqLabelEn}. Please use the ${actualLabelEn} portal to log in.`,
    error_hi: `यह नंबर ${actualLabelHi} के रूप में पंजीकृत है। कृपया लॉगिन करने के लिए ${actualLabelHi} पोर्टल चुनें।`,
    code: 'WRONG_PORTAL',
    registered_role: existingRole,
  };
}

const SendOtpSchema = z.object({
  phone: z.string().min(10).max(16),
  role: z
    .enum(['buyer', 'customer', 'shopkeeper', 'admin'])
    .default('buyer')
    .transform((r) => (r === 'customer' ? ('buyer' as const) : r)),
  mode: z.enum(['login', 'signup', 'auto']).default('auto'),
  preferred_language: z.string().default('hi-en'),
});

const sendOtpHandler = async (req: import('express').Request, res: import('express').Response) => {
  const parsed = SendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please enter a valid 10-digit mobile number.',
      error_hi: 'कृपया मान्य 10 अंकों का मोबाइल नंबर दर्ज करें।',
    });
    return;
  }

  const db = getDb();
  const phone = normalizePhone(parsed.data.phone);
  const { role, mode, preferred_language } = parsed.data;

  const existing = db.prepare('SELECT id, role FROM users WHERE phone = ?').get(phone) as
    | { id: string; role: UserRole }
    | undefined;

  if (existing && existing.role !== role) {
    res.status(409).json(wrongPortalError(existing.role, role));
    return;
  }

  if (mode === 'login' && !existing) {
    res.status(404).json({
      error: `No ${role} account found for ${phone}. Please sign up first.`,
      error_hi: `${phone} के लिए कोई खाता नहीं मिला। कृपया पहले साइन अप करें।`,
      code: 'ACCOUNT_NOT_FOUND',
    });
    return;
  }

  if (mode === 'signup' && existing) {
    res.status(409).json({
      error: `An account with ${phone} already exists. Please log in instead.`,
      error_hi: `${phone} से खाता पहले से मौजूद है। कृपया लॉगिन करें।`,
      code: 'ACCOUNT_EXISTS',
    });
    return;
  }

  const otp = config.mockOtpEnabled
    ? config.mockOtpCode
    : String(Math.floor(100000 + Math.random() * 900000));
  const codeHash = hashOtp(otp);
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();

  db.prepare(
    'INSERT INTO otp_codes (id, phone, role, code_hash, expires_at, attempts) VALUES (?, ?, ?, ?, ?, 0)'
  ).run(crypto.randomUUID(), phone, role, codeHash, expiresAt);

  const sms = await sendSmsOtp(phone, otp, preferred_language);
  res.json({
    ok: true,
    phone,
    message: 'OTP sent to your phone.',
    message_hi: 'आपके फ़ोन पर OTP भेज दिया गया है।',
    expires_in_seconds: 600,
    dev_otp: sms.devOtp,
  });
};

router.post('/send-otp', rateLimit({ windowMs: 60_000, maxRequests: 10, keyPrefix: 'otp-send' }), sendOtpHandler);
router.post('/otp/request', rateLimit({ windowMs: 60_000, maxRequests: 10, keyPrefix: 'otp-send' }), sendOtpHandler);

const VerifyOtpSchema = z.object({
  phone: z.string().min(10).max(16),
  otp: z.string().length(6),
  role: z
    .enum(['buyer', 'customer', 'shopkeeper', 'admin'])
    .default('buyer')
    .transform((r) => (r === 'customer' ? ('buyer' as const) : r)),
  remember_me: z.boolean().default(true),
  // Optional signup metadata (persisted when creating or completing profile)
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().optional().or(z.literal('')),
  preferred_language: z.string().optional(),
  buyer_profile: z
    .object({
      default_address_line: z.string().min(3).max(300),
      landmark: z.string().max(150).optional(),
      lat: z.number().min(-90).max(90).default(28.5677),
      lng: z.number().min(-180).max(180).default(77.2433),
    })
    .optional(),
  shopkeeper_profile: z
    .object({
      store_name: z.string().min(2).max(160),
      store_address: z.string().min(4).max(300),
      lat: z.number().min(-90).max(90).default(28.5677),
      lng: z.number().min(-180).max(180).default(77.2433),
      opening_hours: z.string().default('07:00 - 22:00'),
      delivery_available: z.boolean().default(true),
      pickup_available: z.boolean().default(true),
      delivery_radius_km: z.number().positive().default(3),
      delivery_fee: z.number().min(0).default(20),
      languages: z.array(z.string()).default(['hi', 'en', 'hi-en']),
      gst_number: z.string().max(30).optional(),
      photo_url: z.string().max(500).optional(),
    })
    .optional(),
});

const verifyOtpHandler = (req: import('express').Request, res: import('express').Response) => {
  const parsed = VerifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please enter a valid 6-digit OTP.',
      error_hi: 'कृपया 6 अंकों का मान्य OTP दर्ज करें।',
      details: parsed.error.flatten(),
    });
    return;
  }

  const db = getDb();
  const phone = normalizePhone(parsed.data.phone);
  const { otp, role, remember_me } = parsed.data;

  const existing = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone) as
    | (AuthUser & { id: string })
    | undefined;

  if (existing && existing.role !== role) {
    res.status(409).json(wrongPortalError(existing.role, role));
    return;
  }

  const otpRow = db
    .prepare(
      'SELECT * FROM otp_codes WHERE phone = ? AND role = ? AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1'
    )
    .get(phone, role) as
    | { id: string; code_hash: string; expires_at: string; attempts: number }
    | undefined;

  if (!otpRow) {
    res.status(401).json({
      error: 'Please request an OTP first.',
      error_hi: 'कृपया पहले OTP मंगाएं।',
      code: 'OTP_MISSING',
    });
    return;
  }

  if (otpRow.attempts >= 5) {
    res.status(429).json({
      error: 'Too many wrong OTP attempts. Please request a new OTP.',
      error_hi: 'कई बार गलत OTP डाला गया। कृपया नया OTP मंगाएं।',
      code: 'OTP_LOCKED',
    });
    return;
  }

  if (new Date(otpRow.expires_at).getTime() < Date.now()) {
    res.status(401).json({
      error: 'OTP expired. Please click Resend OTP.',
      error_hi: 'OTP की समय-सीमा समाप्त हो गई है। कृपया नया OTP भेजें।',
      code: 'OTP_EXPIRED',
    });
    return;
  }

  if (hashOtp(otp) !== otpRow.code_hash) {
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(otpRow.id);
    res.status(401).json({
      error: 'Incorrect OTP. Please try again.',
      error_hi: 'गलत OTP। कृपया फिर से प्रयास करें।',
      code: 'OTP_INVALID',
    });
    return;
  }

  db.prepare("UPDATE otp_codes SET consumed_at = datetime('now') WHERE id = ?").run(otpRow.id);

  let userId = existing?.id;
  const emailVal = parsed.data.email?.trim() || null;
  const langVal = parsed.data.preferred_language || existing?.preferred_language || 'hi-en';
  const nameVal =
    parsed.data.name?.trim() ||
    existing?.name ||
    (role === 'shopkeeper' ? 'Kirana Partner' : 'Kirana Buyer');

  if (!userId) {
    userId = crypto.randomUUID();
    db.prepare(
      'INSERT INTO users (id, phone, email, name, role, preferred_language) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(userId, phone, emailVal, nameVal, role, langVal);
  } else if (parsed.data.name || parsed.data.preferred_language || emailVal) {
    db.prepare(
      'UPDATE users SET name = COALESCE(?, name), email = COALESCE(?, email), preferred_language = COALESCE(?, preferred_language) WHERE id = ?'
    ).run(parsed.data.name?.trim() || null, emailVal, parsed.data.preferred_language || null, userId);
  }

  // Upsert buyer profile & default address if provided
  if (role === 'buyer') {
    const bp = parsed.data.buyer_profile;
    if (bp) {
      db.prepare(`
        INSERT INTO buyer_profiles (user_id, default_address_line, landmark, lat, lng)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          default_address_line = excluded.default_address_line,
          landmark = excluded.landmark,
          lat = excluded.lat,
          lng = excluded.lng,
          updated_at = datetime('now')
      `).run(userId, bp.default_address_line, bp.landmark || null, bp.lat, bp.lng);

      const addrCount = (
        db.prepare('SELECT COUNT(*) AS cnt FROM addresses WHERE user_id = ?').get(userId) as { cnt: number }
      ).cnt;
      if (addrCount === 0) {
        db.prepare(
          'INSERT INTO addresses (id, user_id, label, address_line, landmark, lat, lng, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
        ).run(crypto.randomUUID(), userId, 'Home', bp.default_address_line, bp.landmark || null, bp.lat, bp.lng);
      }
    } else {
      db.prepare('INSERT OR IGNORE INTO buyer_profiles (user_id) VALUES (?)').run(userId);
    }
  }

  // Upsert shopkeeper store & profile if provided
  if (role === 'shopkeeper') {
    const sp = parsed.data.shopkeeper_profile;
    const approvalStatus = config.autoApproveShopkeepers ? 'approved' : 'pending';
    const verificationStatus = config.autoApproveShopkeepers ? 'approved' : 'pending_verification';

    if (sp) {
      const existingStore = db.prepare('SELECT id FROM stores WHERE owner_id = ? LIMIT 1').get(userId) as
        | { id: string }
        | undefined;
      let storeId = existingStore?.id;
      if (!storeId) {
        storeId = crypto.randomUUID();
        db.prepare(`
          INSERT INTO stores (
            id, owner_id, name, address, phone, lat, lng, opening_hours,
            delivery_available, pickup_available, delivery_radius_km, delivery_fee,
            languages_json, approval_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          storeId,
          userId,
          sp.store_name,
          sp.store_address,
          phone,
          sp.lat,
          sp.lng,
          sp.opening_hours,
          sp.delivery_available ? 1 : 0,
          sp.pickup_available ? 1 : 0,
          sp.delivery_radius_km,
          sp.delivery_fee,
          JSON.stringify(sp.languages),
          approvalStatus
        );
      }
      db.prepare(`
        INSERT INTO shopkeeper_profiles (user_id, store_id, gst_number, photo_url, verification_status)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          store_id = COALESCE(excluded.store_id, shopkeeper_profiles.store_id),
          gst_number = COALESCE(excluded.gst_number, shopkeeper_profiles.gst_number),
          photo_url = COALESCE(excluded.photo_url, shopkeeper_profiles.photo_url),
          updated_at = datetime('now')
      `).run(userId, storeId, sp.gst_number || null, sp.photo_url || null, verificationStatus);
    } else {
      db.prepare('INSERT OR IGNORE INTO shopkeeper_profiles (user_id, verification_status) VALUES (?, ?)').run(
        userId,
        verificationStatus
      );
    }
  }

  const user = db
    .prepare('SELECT id, phone, email, name, role, preferred_language FROM users WHERE id = ?')
    .get(userId) as unknown as AuthUser;

  const token = createSessionAndSetCookies(db, res, user, remember_me);
  res.json({ token, ...hydrateAuthPayload(db, user) });
};

router.post('/verify-otp', rateLimit({ windowMs: 60_000, maxRequests: 20, keyPrefix: 'otp-ver' }), verifyOtpHandler);
router.post('/otp/verify', rateLimit({ windowMs: 60_000, maxRequests: 20, keyPrefix: 'otp-ver' }), verifyOtpHandler);

// Optional Email + Password fallback
router.post('/signup-password', (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(120),
    phone: z.string().min(10).max(16),
    email: z.string().email(),
    password: z.string().min(6).max(100),
    role: z.enum(['buyer', 'shopkeeper']),
    preferred_language: z.string().default('hi-en'),
    remember_me: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please fill name, phone, valid email, and a 6+ char password.',
      error_hi: 'कृपया नाम, फ़ोन, मान्य ईमेल और कम से कम 6 अक्षरों का पासवर्ड भरें।',
    });
    return;
  }

  const db = getDb();
  const phone = normalizePhone(parsed.data.phone);
  const existingByPhone = db.prepare('SELECT role FROM users WHERE phone = ?').get(phone) as { role: string } | undefined;
  if (existingByPhone) {
    if (existingByPhone.role !== parsed.data.role) {
      res.status(409).json(wrongPortalError(existingByPhone.role, parsed.data.role));
      return;
    }
    res.status(409).json({ error: 'Account already exists for this phone. Please log in.', error_hi: 'यह नंबर पहले से पंजीकृत है।' });
    return;
  }

  const existingByEmail = db.prepare('SELECT role FROM users WHERE LOWER(email) = LOWER(?)').get(parsed.data.email) as { role: string } | undefined;
  if (existingByEmail) {
    res.status(409).json({ error: 'Email already registered.', error_hi: 'यह ईमेल पहले से पंजीकृत है।' });
    return;
  }

  const userId = crypto.randomUUID();
  db.prepare(
    'INSERT INTO users (id, phone, email, password_hash, name, role, preferred_language) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    userId,
    phone,
    parsed.data.email.toLowerCase(),
    hashPassword(parsed.data.password),
    parsed.data.name,
    parsed.data.role,
    parsed.data.preferred_language
  );

  if (parsed.data.role === 'buyer') {
    db.prepare('INSERT OR IGNORE INTO buyer_profiles (user_id) VALUES (?)').run(userId);
  } else {
    db.prepare('INSERT OR IGNORE INTO shopkeeper_profiles (user_id, verification_status) VALUES (?, ?)').run(
      userId,
      config.autoApproveShopkeepers ? 'approved' : 'pending_verification'
    );
  }

  const user = db
    .prepare('SELECT id, phone, email, name, role, preferred_language FROM users WHERE id = ?')
    .get(userId) as unknown as AuthUser;
  const token = createSessionAndSetCookies(db, res, user, parsed.data.remember_me);
  res.status(201).json({ token, ...hydrateAuthPayload(db, user) });
});

router.post('/login-password', rateLimit({ windowMs: 60_000, maxRequests: 15, keyPrefix: 'pw-login' }), (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
    role: z.enum(['buyer', 'shopkeeper', 'admin']),
    remember_me: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.', error_hi: 'मान्य ईमेल और पासवर्ड दर्ज करें।' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
    .get(parsed.data.email) as (AuthUser & { password_hash: string | null }) | undefined;

  if (!row || !row.password_hash || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.', error_hi: 'ईमेल या पासवर्ड गलत है।' });
    return;
  }

  if (row.role !== parsed.data.role) {
    res.status(409).json(wrongPortalError(row.role, parsed.data.role));
    return;
  }

  const authUser: AuthUser = {
    id: row.id,
    phone: row.phone,
    email: row.email,
    name: row.name,
    role: row.role,
    preferred_language: row.preferred_language,
  };
  const token = createSessionAndSetCookies(db, res, authUser, parsed.data.remember_me);
  res.json({ token, ...hydrateAuthPayload(db, authUser) });
});

router.post('/refresh', (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const rawRefresh = cookies[REFRESH_COOKIE_NAME];
  if (!rawRefresh) {
    res.status(401).json({ error: 'No refresh session found', code: 'NO_REFRESH' });
    return;
  }

  const db = getDb();
  const session = db
    .prepare('SELECT * FROM sessions WHERE refresh_token_hash = ? AND revoked_at IS NULL')
    .get(hashToken(rawRefresh)) as
    | { id: string; user_id: string; remember_me: number; expires_at: string }
    | undefined;

  if (!session || new Date(session.expires_at).getTime() < Date.now()) {
    clearAuthCookies(res);
    res.status(401).json({ error: 'Refresh session expired', code: 'REFRESH_EXPIRED' });
    return;
  }

  const user = db
    .prepare('SELECT id, phone, email, name, role, preferred_language FROM users WHERE id = ?')
    .get(session.user_id) as unknown as AuthUser | undefined;
  if (!user) {
    clearAuthCookies(res);
    res.status(401).json({ error: 'User no longer exists' });
    return;
  }

  // Rotate refresh session
  db.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE id = ?").run(session.id);
  const token = createSessionAndSetCookies(db, res, user, session.remember_me === 1);
  res.json({ token, ...hydrateAuthPayload(db, user) });
});

router.post('/logout', (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const rawRefresh = cookies[REFRESH_COOKIE_NAME];
  if (rawRefresh) {
    const db = getDb();
    db.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE refresh_token_hash = ?").run(
      hashToken(rawRefresh)
    );
  }
  clearAuthCookies(res);
  res.json({ ok: true, message: 'Logged out successfully.' });
});

router.post('/demo-login', (req, res) => {
  const schema = z.object({
    role: z.enum(['buyer', 'customer', 'shopkeeper', 'admin']),
    phone: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid role' });
    return;
  }

  const mappedRole: UserRole = parsed.data.role === 'customer' ? 'buyer' : parsed.data.role;
  const db = getDb();
  const user = parsed.data.phone
    ? (db.prepare('SELECT * FROM users WHERE phone = ?').get(normalizePhone(parsed.data.phone)) as AuthUser | undefined)
    : (db.prepare('SELECT * FROM users WHERE role = ? ORDER BY created_at ASC LIMIT 1').get(mappedRole) as
        | AuthUser
        | undefined);

  if (!user) {
    res.status(404).json({ error: `No demo user found for role ${mappedRole}. Run seed first.` });
    return;
  }

  if (user.role !== mappedRole) {
    res.status(409).json(wrongPortalError(user.role, mappedRole));
    return;
  }

  const authUser: AuthUser = {
    id: user.id,
    phone: user.phone,
    email: user.email,
    name: user.name,
    role: user.role,
    preferred_language: user.preferred_language,
  };

  const token = createSessionAndSetCookies(db, res, authUser, true);
  res.json({ token, ...hydrateAuthPayload(db, authUser) });
});

router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const user = db
    .prepare('SELECT id, phone, email, name, role, preferred_language, created_at FROM users WHERE id = ?')
    .get(req.user!.id) as unknown as AuthUser | undefined;
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json(hydrateAuthPayload(db, user));
});

router.post('/addresses', requireAuth, (req, res) => {
  const schema = z.object({
    label: z.string().min(1).max(50).default('Home'),
    address_line: z.string().min(4).max(300),
    landmark: z.string().max(150).optional(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid address fields', details: parsed.error.flatten() });
    return;
  }

  const db = getDb();
  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO addresses (id, user_id, label, address_line, landmark, lat, lng, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
  ).run(
    id,
    req.user!.id,
    parsed.data.label,
    parsed.data.address_line,
    parsed.data.landmark || null,
    parsed.data.lat,
    parsed.data.lng
  );
  const address = db.prepare('SELECT * FROM addresses WHERE id = ?').get(id);
  res.status(201).json({ address });
});

export default router;
