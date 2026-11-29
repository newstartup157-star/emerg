import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { ACCESS_COOKIE_NAME, parseCookies, type AuthUser } from '../middleware/auth.js';

interface ConnectedClient {
  ws: WebSocket;
  userId?: string;
  role?: string;
  storeIds: Set<string>;
}

const clients = new Set<ConnectedClient>();

export function initRealtimeServer(httpServer: Server): void {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const client: ConnectedClient = { ws, storeIds: new Set() };

    try {
      const url = new URL(req.url || '', 'http://localhost');
      const cookies = parseCookies(req.headers.cookie);
      const token = url.searchParams.get('token') || cookies[ACCESS_COOKIE_NAME];
      const storeId = url.searchParams.get('storeId');
      if (token) {
        const decoded = jwt.verify(token, config.jwtSecret) as AuthUser;
        client.userId = decoded.id;
        client.role = decoded.role;
      }
      if (storeId) {
        client.storeIds.add(storeId);
      }
    } catch {
      // Allow anonymous subscriptions by explicit subscribe message in dev
    }

    clients.add(client);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; userId?: string; storeId?: string };
        if (msg.type === 'subscribe') {
          if (msg.userId) client.userId = msg.userId;
          if (msg.storeId) client.storeIds.add(msg.storeId);
          ws.send(JSON.stringify({ type: 'subscribed', ok: true }));
        }
      } catch {
        // ignore malformed client messages
      }
    });

    ws.on('close', () => {
      clients.delete(client);
    });

    ws.send(JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() }));
  });
}

export function broadcastToUser(userId: string, event: string, payload: unknown): void {
  const message = JSON.stringify({ type: event, payload, timestamp: new Date().toISOString() });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN && client.userId === userId) {
      client.ws.send(message);
    }
  }
}

export function broadcastToStore(storeId: string, event: string, payload: unknown): void {
  const message = JSON.stringify({ type: event, payload, timestamp: new Date().toISOString() });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN && client.storeIds.has(storeId)) {
      client.ws.send(message);
    }
  }
}
