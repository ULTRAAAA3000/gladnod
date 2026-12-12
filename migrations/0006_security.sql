-- Security review 2026-12-12.
-- Failed sign-ins counted per account AND per client network (keyed HMAC, no raw IP),
-- so strangers can't lock an owner out by guessing wrong passwords from elsewhere.
CREATE TABLE IF NOT EXISTS login_fails (
  key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  n INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_fails_user ON login_fails(user_id);
-- Paddle can deliver webhooks out of order: remember the newest event applied per account.
ALTER TABLE users ADD COLUMN paddle_event_at INTEGER;
