# Voice Kirana — Backend API Reference

Base URL: `http://localhost:4000` (proxied at `/api` in Vite dev server).
Protected endpoints require `Authorization: Bearer <jwt>`.

## 1. Authentication & Addresses (`/api/auth`)
- `POST /api/auth/otp/request` — Request 6-digit OTP (`{ phone, name?, role, preferred_language? }`). Returns `dev_otp` in non-production environments. Rate-limited.
- `POST /api/auth/otp/verify` — Verify OTP (`{ phone, otp }`). Returns `{ token, user, addresses, stores }`.
- `POST /api/auth/demo-login` — Instant role-switch login for MVP demos (`{ role: 'customer' | 'shopkeeper' | 'admin', phone? }`).
- `GET /api/auth/me` — Get authenticated user profile, saved addresses, and owned stores.
- `POST /api/auth/addresses` — Save delivery address (`{ label, address_line, landmark?, lat, lng }`).

## 2. Voice, Parsing & Budget Planning (`/api/voice`, Rate-Limited)
- `POST /api/voice/transcribe` — Multipart audio (`audio`) or JSON `{ transcript_hint, language }`. Processes audio strictly in-memory without disk storage.
- `POST /api/voice/parse` — Parses Hinglish/Hindi/English transcript (`{ transcript }`) into strict JSON array:
  `[{ raw_text, product_name_normalized, quantity, unit, brand_preference, confidence, needs_confirmation }]`.
- `POST /api/voice/budget-plan` — Generates an editable staple basket within a budget (`{ prompt }`, e.g. `"Rs 1500 mein mahine ka rashan"`).

## 3. Shopping Lists (`/api/lists`)
- `GET /api/lists` — List customer's saved shopping lists and items.
- `POST /api/lists` — Create a shopping list (`{ title, source_transcript?, budget_limit?, items }`).
- `PUT /api/lists/:id` — Update list title and items (edit, reorder, add, delete).
- `DELETE /api/lists/:id` — Delete a shopping list.

## 4. Stores, Inventory & Insights (`/api/stores`)
- `GET /api/stores/nearby?lat=28.5677&lng=77.2433&radius_km=8` — Find approved nearby stores sorted by distance with open/closed, rating, delivery/pickup flags.
- `GET /api/stores/my` — Shopkeeper's store profiles.
- `POST /api/stores` — Register a new Kirana store (created with `approval_status = 'pending'`).
- `PUT /api/stores/:id` — Update store profile (hours, open/closed toggle, delivery radius, fee, languages).
- `GET /api/stores/:id/inventory?q=...` — Search or list store inventory SKUs.
- `POST /api/stores/:id/inventory` — Add a new product SKU.
- `PUT /api/stores/:id/inventory/:itemId` — Update price, stock quantity, unit, or `in_stock` toggle.
- `DELETE /api/stores/:id/inventory/:itemId` — Remove SKU from store inventory.
- `POST /api/stores/:id/inventory/bulk-upload` — Multipart `.csv` or `.xlsx` upload (`file`) to bulk insert/update SKUs.
- `GET /api/stores/:id/insights` — Returns `top_selling`, `out_of_stock_requests`, `daily_summary`, `weekly_summary`, and `daily_trend`.

## 5. Multi-Store Quotations (`/api/quotes`)
- `POST /api/quotes/compare` — Match a shopping list (`list_id` or inline `items`) against `store_ids[]` using fuzzy + trigram cosine similarity and unit conversion. Returns per-store `available`, `partial`, `unavailable` counts, line items, and out-of-stock `alternatives[]`.

## 6. Orders, Confirmation, Billing & Repeat (`/api/orders`)
- `GET /api/orders` — List orders scoped to current user (customer, shopkeeper store, or admin).
- `GET /api/orders/:id` — Detailed order with items and latest payment.
- `POST /api/orders` — Submit order from quotation (`{ store_id, quotation_id, fulfillment_type, delivery_address?, customer_note? }`). Broadcasts `order:new` over WebSocket.
- `POST /api/orders/:id/shopkeeper-review` — Shopkeeper accepts/rejects, edits quantities/prices, marks unavailable, suggests alternatives, adds note, and sets `bill_confirmed = 1`.
- `PATCH /api/orders/:id/status` — Transition order (`accepted -> packed -> out_for_delivery | ready_for_pickup -> completed`) or switch fulfillment type. Decrements inventory on `packed`.
- `POST /api/orders/:id/repeat` — One-tap clone of past order items into a fresh editable shopping list.
- `GET /api/orders/:id/invoice.pdf` — Generates and downloads a PDF 1.4 tax invoice.

## 7. Payments (`/api/payments`)
- `POST /api/payments/upi/intent` — Creates a Razorpay Sandbox UPI order & `upi://pay` intent URI.
- `POST /api/payments/upi/verify` — Verifies & captures UPI payment, sets `payment_status = 'paid'`.
- `POST /api/payments/offline` — Selects `cod` or `pay_at_pickup`.

## 8. Notifications & Admin (`/api/notifications`, `/api/admin`)
- `GET /api/notifications` & `POST /api/notifications/read-all` — In-app/push notification feed.
- `GET /api/admin/stores` — All stores with SKU and order counts.
- `PATCH /api/admin/stores/:id/approval` — Approve, reject, or suspend a store.
- `GET /api/admin/orders` — Platform-wide orders and GMV summary metrics.

## 9. Real-Time WebSocket (`/ws`)
Connect with `?token=<jwt>&storeId=<id>` or send `{ "type": "subscribe", "userId": "...", "storeId": "..." }`.
Server emits `order:new`, `order:updated`, `order:paid`, and `notification` events.
