import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { seedDatabase } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');
const DEFAULT_DB_PATH = path.join(__dirname, 'avante_crew.db');

let activeDb = null;
let activeDbPath = null;

/**
 * Open and initialize a SQLite database (WAL + foreign keys + schema + auto-seed if empty).
 */
export function createDatabase(dbPath = process.env.AVANTE_DB_PATH || DEFAULT_DB_PATH, { autoSeed = true } = {}) {
  const isMemory = dbPath === ':memory:';
  if (!isMemory) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  if (!isMemory) {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  if (autoSeed) {
    const row = db.prepare('SELECT COUNT(*) AS count FROM seafarers').get();
    if (!row || row.count === 0) {
      seedDatabase(db);
    }
  }

  return db;
}

/**
 * Get the singleton database instance, initializing it on first access.
 */
export function getDb() {
  const targetPath = process.env.AVANTE_DB_PATH || DEFAULT_DB_PATH;
  if (!activeDb || activeDbPath !== targetPath) {
    if (activeDb) {
      try {
        activeDb.close();
      } catch {
        // ignore close errors
      }
    }
    activeDb = createDatabase(targetPath, { autoSeed: true });
    activeDbPath = targetPath;
  }
  return activeDb;
}

/**
 * Explicitly initialize or replace the singleton database (useful for tests).
 */
export function initDb(dbPath) {
  if (activeDb) {
    try {
      activeDb.close();
    } catch {
      // ignore
    }
  }
  const targetPath = dbPath || process.env.AVANTE_DB_PATH || DEFAULT_DB_PATH;
  activeDb = createDatabase(targetPath, { autoSeed: true });
  activeDbPath = targetPath;
  return activeDb;
}

/**
 * Close the singleton database connection cleanly.
 */
export function closeDb() {
  if (activeDb) {
    try {
      activeDb.close();
    } catch {
      // ignore
    }
    activeDb = null;
    activeDbPath = null;
  }
}

/**
 * Helper to parse JSON fields safely.
 */
export function safeJsonParse(raw, fallback = []) {
  if (typeof raw !== 'string') return raw ?? fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Record a concise audit/activity log entry.
 */
export function logActivity(db, { action, entityType, entityId = null, actor = 'Sistema', summary }) {
  db.prepare(
    'INSERT INTO activity_logs (action, entity_type, entity_id, actor, summary) VALUES (?, ?, ?, ?, ?)'
  ).run(action, entityType, entityId, actor, summary);
}
