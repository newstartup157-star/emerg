import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { runMigrations } from './db/migrate.js';
import { seedDatabaseIfEmpty } from './db/seed.js';
import { initRealtimeServer } from './services/realtime.js';

runMigrations();
seedDatabaseIfEmpty();

const app = createApp();
const server = http.createServer(app);
initRealtimeServer(server);

server.listen(config.port, () => {
  console.log(`General-ly API + WebSocket server running at http://localhost:${config.port}`);
});
