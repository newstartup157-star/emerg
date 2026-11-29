# Voice Kirana — System Architecture

## Overview
Voice Kirana is a multi-role, mobile-first PWA + Node.js/TypeScript backend connecting neighbourhood customers with local Kirana stores. All three roles (Customer App, Shopkeeper Dashboard, Admin Panel) live in a single unified codebase with role-based JWT authentication.

## Architecture Diagram
```
[Customer PWA / Shopkeeper Dashboard / Admin Panel] (React + TypeScript + Tailwind + Web Speech API + Service Worker)
        │
        ├── REST (HTTPS / JSON) ──────────────────────────┐
        └── WebSocket (/ws) ──────────────────────────────┤
                                                          ▼
                                       [Express + ws API Server (Node.js + TS)]
                                         ├── Auth & OTP (JWT + role guard)
                                         ├── Sliding-window Rate Limiter
                                         ├── STT Adapter (Sarvam AI / Whisper / Web Speech fallback)
                                         ├── AI Parser & Budget Engine (OpenAI / Gemini / Offline Hinglish NLP)
                                         ├── Smart Matcher (Fuzzy Levenshtein + Token Overlap + Trigram Cosine)
                                         ├── Quotation & PDF Invoice Engine (Pure PDF 1.4 stream)
                                         └── Payments (Razorpay UPI Sandbox + COD / Pay at Pickup)
                                                          │
                                                          ▼
                                       [Database Layer]
                                         ├── Local/MVP: SQLite (node:sqlite) + Haversine geo-distance
                                         └── Prod: PostgreSQL + PostGIS (001_postgres_postgis_schema.sql) + Redis
```

## Folder Structure
- `client/` — Mobile-first PWA (React 18, TypeScript, Tailwind CSS v4, Lucide icons)
  - `src/pages/customer/` — Voice Mic Panel, Editable List, Store Quotes Comparison, Live Tracking & Payments
  - `src/pages/shopkeeper/` — Order Queue, Inventory Manager (with CSV/Excel upload), Demand Insights, Store Profile
  - `src/pages/admin/` — Store Approvals & Platform Order Monitoring
  - `src/i18n/translations.ts` — English & Hindi UI localization
  - `public/sw.js` & `manifest.json` — Offline shell & installable PWA
- `server/` — Express + WebSocket API server
  - `src/routes/` — Modular REST endpoints (`auth`, `voice`, `lists`, `stores`, `quotes`, `orders`, `payments`, `notifications`, `admin`)
  - `src/services/` — Business logic (`stt`, `parser`, `matching`, `budget`, `quotation`, `pdf`, `payments`, `realtime`, `notifications`)
  - `src/db/` — Database client, migration runner, and demo seed script
  - `tests/api.test.ts` — End-to-end automated integration test suite
- `database/migrations/` — Production PostgreSQL + PostGIS schema (`001_postgres_postgis_schema.sql`) and local SQLite schema (`002_sqlite_schema.sql`)
- `docs/` — Architecture, API specification, and AI prompt templates

## Key Engineering & Privacy Decisions
1. **Zero-Config Local Runtime + Production Adapters**: Uses Node 24's built-in `node:sqlite` and an offline deterministic Hinglish NLP engine by default so the MVP runs immediately without external API keys or Docker, while cleanly supporting PostgreSQL + PostGIS, Redis, OpenAI Whisper, Sarvam AI, Gemini, and Razorpay via `.env`.
2. **Audio Privacy**: `multer.memoryStorage()` ensures voice audio is never written to disk and is discarded immediately after transcription.
3. **Offline-Friendly Drafts**: Customer list edits and voice transcripts auto-persist in `localStorage`, backed by a PWA service worker.
4. **Geolocation Consent**: Uses browser `navigator.geolocation.getCurrentPosition` only when explicitly requested by the customer, with a safe neighbourhood default fallback.
