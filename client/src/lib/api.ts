export type UserRole = 'buyer' | 'shopkeeper' | 'admin';

export interface User {
  id: string;
  phone: string;
  email?: string | null;
  name: string;
  role: UserRole;
  preferred_language: string;
}

export interface BuyerProfile {
  user_id: string;
  default_address_line: string | null;
  landmark: string | null;
  lat: number | null;
  lng: number | null;
}

export interface ShopkeeperProfile {
  user_id: string;
  store_id: string | null;
  gst_number: string | null;
  photo_url: string | null;
  verification_status: 'pending_verification' | 'approved' | 'rejected' | 'suspended';
}

export interface SavedAddress {
  id: string;
  label: string;
  address_line: string;
  landmark: string | null;
  lat: number;
  lng: number;
  is_default: number;
}

export interface ParsedItem {
  id?: string;
  raw_text: string;
  product_name_normalized: string;
  quantity: number;
  unit: string;
  brand_preference: string | null;
  confidence: number;
  needs_confirmation?: boolean;
  estimated_price?: number;
}

export interface NearbyStore {
  id: string;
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
  languages: string[];
  rating: number;
  total_ratings: number;
  distance_km: number;
  within_delivery_radius: boolean;
}

export interface AlternativeItem {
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

export interface QuotationResult {
  quotation_id: string;
  store: NearbyStore;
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
    alternatives: AlternativeItem[];
  }>;
}

export interface OrderItem {
  id: string;
  inventory_id: string | null;
  item_name: string;
  requested_qty: number;
  confirmed_qty: number;
  unit: string;
  unit_price: number;
  line_total: number;
  status: 'available' | 'partial' | 'unavailable' | 'substituted';
  alternative_suggestion: string | null;
  shopkeeper_note: string | null;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  store_id: string;
  store_name: string;
  store_address: string;
  store_phone: string;
  customer_name: string;
  customer_phone: string;
  status: string;
  fulfillment_type: 'delivery' | 'pickup';
  delivery_address: string | null;
  customer_note: string | null;
  shopkeeper_note: string | null;
  subtotal: number;
  tax_amount: number;
  delivery_fee: number;
  final_total: number;
  previous_udhaar?: number;
  customer_udhaar?: number;
  total_with_udhaar?: number;
  bill_confirmed: number;
  payment_status: string;
  payment_method: string | null;
  created_at: string;
  items: OrderItem[];
}

export interface UdhaarTransaction {
  id: string;
  store_id: string;
  party_type: 'customer' | 'supplier';
  party_id: string;
  order_id?: string | null;
  order_number?: string | null;
  type: 'credit_added' | 'payment_settled' | 'order_billed' | 'supply_received';
  amount: number;
  balance_before: number;
  balance_after: number;
  notes: string | null;
  created_at: string;
}

export interface CustomerUdhaarAccount {
  id: string;
  store_id: string;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string | null;
  balance: number;
  credit_limit: number;
  status: string;
  notes: string | null;
  store_name?: string;
  store_address?: string;
  store_phone?: string;
  total_orders?: number;
  updated_at: string;
  transactions?: UdhaarTransaction[];
}

export interface SupplierItem {
  name: string;
  qty: number;
  unit: string;
  rate: number;
  line_total: number;
}

export interface Supplier {
  id: string;
  store_id: string;
  supplier_code: string;
  name: string;
  phone: string;
  contact_person: string | null;
  category: string;
  balance: number;
  total_deliveries?: number;
  created_at: string;
  updated_at: string;
}

export interface SupplierReceipt {
  id: string;
  receipt_number: string;
  created_at: string;
  store_id: string;
  store_name?: string;
  store_phone?: string;
  supplier_id: string;
  supplier_code?: string;
  supplier_name?: string;
  supplier_phone?: string;
  items: SupplierItem[];
  supply_amount: number;
  previous_udhaar: number;
  total_due: number;
  paid_amount: number;
  new_udhaar_balance: number;
  payment_method: string;
  notes: string | null;
  udhaar_notice?: string;
}

export interface AuthSessionPayload {
  token?: string;
  user: User;
  buyer_profile?: BuyerProfile | null;
  shopkeeper_profile?: ShopkeeperProfile | null;
  addresses?: SavedAddress[];
  stores?: Array<Record<string, unknown>>;
}

const DRAFT_STORAGE_KEY = 'voice_kirana_offline_draft_v1';

export function saveOfflineDraft(draft: { transcript: string; items: ParsedItem[] }): void {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch {
    // ignore storage quota errors
  }
}

export function loadOfflineDraft(): { transcript: string; items: ParsedItem[]; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

let authToken: string | null = localStorage.getItem('vk_token');

export function setAuthToken(token: string | null): void {
  authToken = token;
  if (token) localStorage.setItem('vk_token', token);
  else localStorage.removeItem('vk_token');
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  errorHi?: string;
  registeredRole?: string;

  constructor(
    message: string,
    status: number,
    opts?: { code?: string; errorHi?: string; registeredRole?: string }
  ) {
    super(message);
    this.status = status;
    this.code = opts?.code;
    this.errorHi = opts?.errorHi;
    this.registeredRole = opts?.registeredRole;
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (r) => {
        if (!r.ok) return false;
        const data = (await r.json()) as { token?: string };
        if (data.token) setAuthToken(data.token);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}, allowRefresh = true): Promise<T> {
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
  };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const resp = await fetch(path, { ...options, headers, credentials: 'include' });

  if (resp.status === 401 && allowRefresh && !path.startsWith('/api/auth/')) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiFetch<T>(path, options, false);
    }
  }

  if (!resp.ok) {
    const errBody = (await resp.json().catch(() => ({ error: resp.statusText }))) as {
      error?: string;
      error_hi?: string;
      code?: string;
      registered_role?: string;
    };
    throw new ApiError(errBody.error || `Request failed (${resp.status})`, resp.status, {
      code: errBody.code,
      errorHi: errBody.error_hi,
      registeredRole: errBody.registered_role,
    });
  }
  return resp.json() as Promise<T>;
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
  } catch {
    // ignore network error on logout
  }
  setAuthToken(null);
}

export interface GrihaUdyogMaker {
  id: string;
  name: string;
  contact_person: string;
  phone: string;
  address: string;
  locality: string;
  story: string;
  years_active: number;
  avatar_emoji: string;
  rating: number;
  total_orders: number;
  total_earnings: number;
  verified: number;
  listings?: PapadListing[];
}

export interface PapadListing {
  id: string;
  maker_id: string;
  title: string;
  variety: string;
  description: string;
  ingredients: string;
  pack_weight_g: number;
  retail_price: number;
  wholesale_price: number;
  min_wholesale_qty: number;
  stock_qty: number;
  is_available: number;
  badge: string;
  maker_name?: string;
  maker_contact?: string;
  maker_phone?: string;
  maker_address?: string;
  maker_locality?: string;
  maker_story?: string;
  maker_rating?: number;
  maker_orders?: number;
  maker_emoji?: string;
}

export interface PapadOrder {
  id: string;
  order_number: string;
  order_type: 'buyer_retail' | 'shopkeeper_wholesale';
  maker_id: string;
  listing_id: string;
  listing_title?: string;
  variety?: string;
  pack_weight_g?: number;
  maker_name?: string;
  maker_phone?: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  notes?: string;
  created_at: string;
}

export async function fetchGrihaUdyogMakers(): Promise<GrihaUdyogMaker[]> {
  const data = await apiFetch<{ ok: boolean; makers: GrihaUdyogMaker[] }>('/api/griha-udyog/makers');
  return data.makers;
}

export async function fetchPapadListings(variety?: string, search?: string): Promise<PapadListing[]> {
  const params = new URLSearchParams();
  if (variety && variety !== 'all') params.set('variety', variety);
  if (search && search.trim()) params.set('search', search.trim());
  const qs = params.toString() ? `?${params.toString()}` : '';
  const data = await apiFetch<{ ok: boolean; listings: PapadListing[] }>(`/api/griha-udyog/listings${qs}`);
  return data.listings;
}

export async function createPapadOrder(order: {
  listing_id: string;
  order_type: 'buyer_retail' | 'shopkeeper_wholesale';
  quantity: number;
  store_id?: string;
  customer_name?: string;
  customer_phone?: string;
  delivery_address?: string;
  payment_method?: 'cod' | 'upi' | 'credit_khata';
  notes?: string;
}): Promise<{ ok: boolean; message: string; order: PapadOrder }> {
  return apiFetch('/api/griha-udyog/orders', {
    method: 'POST',
    body: JSON.stringify(order),
  });
}

export async function fetchPapadOrders(storeId?: string): Promise<PapadOrder[]> {
  const qs = storeId ? `?store_id=${encodeURIComponent(storeId)}` : '';
  const data = await apiFetch<{ ok: boolean; orders: PapadOrder[] }>(`/api/griha-udyog/orders${qs}`);
  return data.orders;
}

export async function registerGrihaMaker(maker: {
  name: string;
  contact_person: string;
  phone: string;
  address: string;
  locality?: string;
  story?: string;
  years_active?: number;
  avatar_emoji?: string;
}): Promise<{ ok: boolean; message: string; maker: GrihaUdyogMaker }> {
  return apiFetch('/api/griha-udyog/makers', {
    method: 'POST',
    body: JSON.stringify(maker),
  });
}
