# General-ly (Voice Kirana) — बोलो और मंगाओ

Voice-first neighbourhood grocery ordering. React + Vite client, Express + SQLite server, plus the **Scribe** desktop dictation app (in `/scribe`, downloadable from the site at `/scribe`).

## Run locally
Requires Node 22.5+.

```bash
npm run install:all
npm run seed
npm run dev
```
Open http://localhost:5180

## Demo logins (OTP code: `123456`, password: `password123`)
| Role | Phone | Email |
|---|---|---|
| Buyer | +919876543210 | priya@voicekirana.in |
| Shopkeeper | +919811111111 | gupta@voicekirana.in |
| Admin | +919999999999 | admin@voicekirana.in |

Admin panel: `/admin`

## Deploy on Render
1. Push this folder to a GitHub repo.
2. Render → New → Blueprint → pick the repo (uses `render.yaml`).
3. After first deploy, set `CLIENT_URL` to your Render URL.

Build: `npm run build` · Start: `npm start` (the server also serves the built website).

## Scribe
Source in `/scribe`. The site serves the zip at `/downloads/scribe-main.zip`. Scribe runs on the user's own Mac or Windows PC (needs a free Groq key); it cannot run on the web server.

## Env
Copy `.env.example` to `.env`. Everything works with no API keys.
