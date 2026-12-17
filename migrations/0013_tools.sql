-- Public free tools (2026-12-17): /scanner and /consent-mode-checker.
-- One cached result per domain (public websites only), reused for 6 hours so nobody can use us to hammer a site.
-- Rows are deleted after 7 days by the daily cron.
CREATE TABLE IF NOT EXISTS tool_checks (
  domain TEXT PRIMARY KEY,
  checked_at INTEGER NOT NULL,
  result TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tool_checks_time ON tool_checks(checked_at);
-- Fresh checks per visitor per day. key = daily-salted HMAC of the IP (same as rate limits), never the IP itself.
CREATE TABLE IF NOT EXISTS tool_quota (
  key TEXT PRIMARY KEY,
  day INTEGER NOT NULL,
  n INTEGER NOT NULL
);
