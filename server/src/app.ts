import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import buyerRoutes from './routes/buyer.js';
import shopkeeperRoutes from './routes/shopkeeper.js';
import voiceRoutes from './routes/voice.js';
import listRoutes from './routes/lists.js';
import storeRoutes from './routes/stores.js';
import quoteRoutes from './routes/quotes.js';
import orderRoutes from './routes/orders.js';
import paymentRoutes from './routes/payments.js';
import notificationRoutes from './routes/notifications.js';
import adminRoutes from './routes/admin.js';
import udhaarRoutes from './routes/udhaar.js';
import grihaUdyogRoutes from './routes/grihaUdyog.js';
import { config } from './config.js';

export function createApp() {
  const app = express();

  const allowedOrigins = new Set(
    [config.clientUrl, 'http://localhost:5173', 'http://localhost:5180', 'http://127.0.0.1:5173', 'http://127.0.0.1:5180']
      .flatMap((o) => o.split(','))
      .map((o) => o.trim())
      .filter(Boolean)
  );
  app.set('trust proxy', 1);
  app.use(
    cors({
      origin: (origin, cb) => {
        // same-origin requests and non-browser clients have no Origin header
        if (!origin || allowedOrigins.has(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'voice-kirana-api', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/buyer', buyerRoutes);
  app.use('/api/shopkeeper', shopkeeperRoutes);
  app.use('/api/voice', voiceRoutes);
  app.use('/api/lists', listRoutes);
  app.use('/api/stores', storeRoutes);
  app.use('/api/quotes', quoteRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/udhaar', udhaarRoutes);
  app.use('/api/griha-udyog', grihaUdyogRoutes);

  // Serve the built React app (production / Render). API routes above take priority.
  const here = path.dirname(fileURLToPath(import.meta.url));
  const clientDist = path.resolve(here, '../../client/dist');
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/|ws).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
