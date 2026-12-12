import type { Env } from '../env';
import init from '../../migrations/0001_init.sql';

let ready: Promise<void> | null = null;

/**
 * Create the tables on the first request after a fresh deploy, so the app works
 * without a manual `wrangler d1 migrations apply`. Records the migration the
 * same way wrangler does, so later migrations apply normally.
 */
export function ensureSchema(env: Env): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const t = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'`).first();
      if (t) return;
      const statements = init.replace(/--[^\n]*/g, '').split(';').map((s) => s.trim()).filter(Boolean);
      await env.DB.batch([
        ...statements.map((s) => env.DB.prepare(s)),
        env.DB.prepare(`CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)`),
        env.DB.prepare(`INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0001_init.sql')`),
      ]);
      console.log('database schema created');
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}
