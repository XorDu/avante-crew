import { createApp } from './app.js';
import { getDb } from './db/database.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

// Initialize SQLite database and auto-seed on first boot if empty
getDb();

const app = createApp();
const server = app.listen(PORT, HOST, () => {
  console.log(
    `[AVANTE Crew] Server listening on http://${HOST}:${PORT} — Go Avante Full Ahead`
  );
});

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
