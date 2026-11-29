import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { broadcastToUser } from './realtime.js';

export type NotificationChannel = 'push' | 'sms' | 'whatsapp' | 'in_app';

export function sendNotification(
  db: DatabaseSync,
  params: {
    userId: string;
    orderId?: string;
    title: string;
    body: string;
    channels?: NotificationChannel[];
  }
): void {
  const channels = params.channels || ['in_app', 'push'];
  const stmt = db.prepare(`
    INSERT INTO notifications (id, user_id, order_id, channel, title, body)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const channel of channels) {
    stmt.run(
      crypto.randomUUID(),
      params.userId,
      params.orderId || null,
      channel,
      params.title,
      params.body
    );
  }

  broadcastToUser(params.userId, 'notification', {
    orderId: params.orderId,
    title: params.title,
    body: params.body,
    channels,
  });
}
