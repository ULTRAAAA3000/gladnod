-- Operator settings edited in /admin (2026-12-18). key "beta" holds the beta limits as JSON.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
